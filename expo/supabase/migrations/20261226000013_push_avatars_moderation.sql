-- Push, Profilbilder, Konto löschen, Melden/Blockieren, Vorbereitung Store-Käufe

-- Push-Token liegt absichtlich NICHT in profiles (die sind für alle lesbar)
CREATE TABLE public.push_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  token text,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reported_user_id uuid,
  bet_id uuid,
  reason text NOT NULL,
  snapshot text,
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);
ALTER TABLE public.push_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY push_settings_own ON public.push_settings FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY blocks_own ON public.blocks FOR SELECT USING (auth.uid() = blocker_id);
REVOKE ALL ON public.push_settings, public.blocks, public.reports FROM anon, authenticated;
GRANT SELECT ON public.push_settings, public.blocks TO authenticated;

-- p_token NULL = Token unverändert lassen
CREATE OR REPLACE FUNCTION public.set_push(p_enabled boolean, p_token text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF p_token IS NOT NULL THEN
    UPDATE public.push_settings SET token = NULL WHERE token = p_token AND user_id <> auth.uid();
  END IF;
  INSERT INTO public.push_settings (user_id, token, enabled) VALUES (auth.uid(), p_token, p_enabled)
  ON CONFLICT (user_id) DO UPDATE SET enabled = p_enabled,
    token = coalesce(p_token, push_settings.token), updated_at = now();
END; $$;

CREATE OR REPLACE FUNCTION public.clear_push_token()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ UPDATE public.push_settings SET token = NULL WHERE user_id = auth.uid() $$;

DO $do$ BEGIN CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pg_net nicht verfügbar: %', SQLERRM; END $do$;

-- Intern: an den Expo-Push-Dienst senden; Fehler brechen nie eine Wette ab
CREATE OR REPLACE FUNCTION public.send_push(p_users uuid[], p_title text, p_body text, p_bet uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_messages jsonb;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('to', token, 'title', p_title, 'body', p_body, 'sound', 'default',
    'data', jsonb_build_object('betId', p_bet))) INTO v_messages
  FROM (SELECT token FROM public.push_settings WHERE user_id = ANY (p_users) AND enabled AND token IS NOT NULL LIMIT 100) t;
  IF v_messages IS NULL OR to_regnamespace('net') IS NULL THEN RETURN; END IF;
  EXECUTE 'SELECT net.http_post(url := $1, body := $2)' USING 'https://exp.host/--/api/v2/push/send', v_messages;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'send_push: %', SQLERRM;
END; $$;

CREATE OR REPLACE FUNCTION public.bet_people(b public.bets)
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT u), '{}') FROM (
    SELECT b.creator_id AS u UNION ALL SELECT b.opponent_id
    UNION ALL SELECT user_id FROM public.pool_entries WHERE bet_id = b.id) s WHERE u IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.on_bet_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_users uuid[]; v_admin uuid; v_winners uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.visibility = 'crew' THEN
      SELECT array_agg(user_id) INTO v_users FROM public.crew_members m WHERE m.crew_id = NEW.crew_id
        AND m.user_id <> NEW.creator_id
        AND NOT EXISTS (SELECT 1 FROM public.blocks x WHERE x.blocker_id = m.user_id AND x.blocked_id = NEW.creator_id);
      PERFORM public.send_push(v_users, 'Neue Crew-Wette', NEW.title, NEW.id);
    END IF;
    RETURN NULL;
  END IF;
  IF OLD.opponent_id IS NULL AND NEW.opponent_id IS NOT NULL THEN
    PERFORM public.send_push(ARRAY[NEW.creator_id], 'Wette angenommen', NEW.title, NEW.id);
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'waiting_result' THEN
      PERFORM public.send_push(array_remove(ARRAY[NEW.creator_id, NEW.opponent_id], auth.uid()),
        'Dein Ergebnis fehlt', NEW.title, NEW.id);
    ELSIF NEW.status = 'disputed' THEN
      v_admin := CASE WHEN NEW.crew_id IS NULL THEN NULL ELSE public.crew_admin(NEW.crew_id) END;
      IF v_admin IS NOT NULL AND v_admin IS DISTINCT FROM NEW.creator_id AND v_admin IS DISTINCT FROM NEW.opponent_id THEN
        PERFORM public.send_push(ARRAY[v_admin], 'Admin-Entscheidung fällig', NEW.title, NEW.id);
      END IF;
      PERFORM public.send_push(ARRAY[NEW.creator_id, NEW.opponent_id], 'Streitfall', NEW.title, NEW.id);
    END IF;
  END IF;
  RETURN NULL;
END; $$;
CREATE TRIGGER bets_push AFTER INSERT OR UPDATE ON public.bets FOR EACH ROW EXECUTE FUNCTION public.on_bet_push();

-- erst am Ende der Transaktion, dann stehen die Gewinner fest
CREATE OR REPLACE FUNCTION public.on_bet_end_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_all uuid[]; v_winners uuid[]; v_losers uuid[];
BEGIN
  v_all := public.bet_people(NEW);
  IF NEW.status = 'completed' THEN
    SELECT coalesce(array_agg(user_id), '{}') INTO v_winners FROM public.bet_winners WHERE bet_id = NEW.id;
    SELECT array_agg(u) INTO v_losers FROM unnest(v_all) u WHERE NOT u = ANY (v_winners);
    PERFORM public.send_push(v_winners, 'Gewonnen! 🏆', NEW.title, NEW.id);
    PERFORM public.send_push(v_losers, 'Ergebnis steht fest', NEW.title, NEW.id);
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'pending' THEN
    PERFORM public.send_push(array_remove(v_all, auth.uid()), 'Wette storniert', NEW.title, NEW.id);
  END IF;
  RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER bets_end_push AFTER UPDATE ON public.bets DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('completed','cancelled'))
  EXECUTE FUNCTION public.on_bet_end_push();

-- Abgelaufene Wetten, für die jemand tätig werden muss (einmalige Erinnerung)
ALTER TABLE public.bets ADD COLUMN IF NOT EXISTS due_notified_at timestamptz;
CREATE OR REPLACE FUNCTION public.notify_due_bets()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.bets; n integer := 0;
BEGIN
  FOR b IN SELECT * FROM public.bets WHERE status = 'active' AND expires_at <= now() AND due_notified_at IS NULL
    FOR UPDATE SKIP LOCKED LOOP
    UPDATE public.bets SET due_notified_at = now() WHERE id = b.id;
    IF b.kind = 'pool' THEN
      PERFORM public.send_push(ARRAY[coalesce(public.crew_admin(b.crew_id), b.creator_id)], 'Entscheidung fällig', b.title, b.id);
    ELSE
      PERFORM public.send_push(ARRAY[b.creator_id, b.opponent_id], 'Wer hat gewonnen?', b.title, b.id);
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END; $$;
DO $do$ BEGIN PERFORM cron.schedule('notify-due-bets', '*/10 * * * *', 'SELECT public.notify_due_bets()');
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pg_cron nicht verfügbar: %', SQLERRM; END $do$;

-- Blockieren: zwischen blockierten Nutzern kommt keine Wette zustande
CREATE OR REPLACE FUNCTION public.blocked_between(a uuid, b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.blocks WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a))
$$;
CREATE OR REPLACE FUNCTION public.guard_blocked_duel() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.blocked_between(NEW.creator_id, NEW.opponent_id) THEN RAISE EXCEPTION 'Nicht möglich: Zwischen euch besteht eine Blockierung'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER bets_guard_blocked BEFORE UPDATE OF opponent_id ON public.bets FOR EACH ROW
  WHEN (OLD.opponent_id IS NULL AND NEW.opponent_id IS NOT NULL) EXECUTE FUNCTION public.guard_blocked_duel();
CREATE OR REPLACE FUNCTION public.guard_blocked_pool() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.blocked_between(NEW.user_id, (SELECT creator_id FROM public.bets WHERE id = NEW.bet_id)) THEN
    RAISE EXCEPTION 'Nicht möglich: Zwischen euch besteht eine Blockierung';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER pool_guard_blocked BEFORE INSERT ON public.pool_entries FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_pool();

CREATE OR REPLACE FUNCTION public.set_block(p_user uuid, p_blocked boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'Du kannst dich nicht selbst blockieren'; END IF;
  IF p_blocked THEN
    INSERT INTO public.blocks (blocker_id, blocked_id) VALUES (auth.uid(), p_user) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.blocks WHERE blocker_id = auth.uid() AND blocked_id = p_user;
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.report_content(p_user uuid, p_bet uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_snapshot text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF char_length(trim(coalesce(p_reason, ''))) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Gib einen Grund an'; END IF;
  IF (SELECT count(*) FROM public.reports WHERE reporter_id = auth.uid() AND created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'Zu viele Meldungen heute';
  END IF;
  IF p_bet IS NOT NULL THEN
    SELECT concat_ws(' | ', title, description, forfeit, array_to_string(pool_options, ', ')) INTO v_snapshot
    FROM public.bets WHERE id = p_bet AND public.can_see_bet(p_bet);
    IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  END IF;
  INSERT INTO public.reports (reporter_id, reported_user_id, bet_id, reason, snapshot)
  VALUES (auth.uid(), p_user, p_bet, trim(p_reason), v_snapshot);
END; $$;

-- Konto endgültig löschen. Bilddateien entfernt die App vorher über die Storage-API.
CREATE OR REPLACE FUNCTION public.delete_account()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := auth.uid(); b public.bets; c record; v_next uuid;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  -- offene Wetten auflösen, damit andere ihre Coins zurückbekommen
  FOR b IN SELECT * FROM public.bets x WHERE x.status IN ('pending','active','waiting_result','disputed')
    AND v_me = ANY (public.bet_people(x)) FOR UPDATE LOOP
    IF b.kind = 'duel' OR b.creator_id = v_me THEN PERFORM public.refund_bet(b.id, 'Konto gelöscht'); END IF;
  END LOOP;
  FOR c IN SELECT id FROM public.crews WHERE creator_id = v_me LOOP
    SELECT user_id INTO v_next FROM public.crew_members WHERE crew_id = c.id AND user_id <> v_me ORDER BY joined_at LIMIT 1;
    IF v_next IS NULL THEN
      FOR b IN SELECT * FROM public.bets WHERE crew_id = c.id AND status IN ('pending','active','waiting_result','disputed') LOOP
        PERFORM public.refund_bet(b.id, 'Crew aufgelöst');
      END LOOP;
      DELETE FROM public.bets WHERE crew_id = c.id;
      DELETE FROM public.crews WHERE id = c.id;
    ELSE
      UPDATE public.crews SET creator_id = v_next WHERE id = c.id;
    END IF;
  END LOOP;
  DELETE FROM public.bets WHERE creator_id = v_me OR (kind = 'duel' AND opponent_id = v_me);
  UPDATE public.bets SET winner_id = NULL WHERE winner_id = v_me;
  DELETE FROM public.pool_entries WHERE user_id = v_me;
  DELETE FROM public.bet_winners WHERE user_id = v_me;
  DELETE FROM public.honor_debts WHERE debtor_id = v_me OR creditor_id = v_me;
  DELETE FROM public.crew_members WHERE user_id = v_me;
  DELETE FROM public.transactions WHERE user_id = v_me;
  UPDATE public.reports SET reporter_id = NULL WHERE reporter_id = v_me;
  DELETE FROM public.profiles WHERE id = v_me;
  DELETE FROM auth.users WHERE id = v_me;
END; $$;

-- Echte Store-Käufe (später): nur der Server (RevenueCat-Webhook) schreibt Coins gut, jede Transaktion einmal
CREATE TABLE public.store_purchases (
  transaction_id text PRIMARY KEY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  product_id text NOT NULL,
  coins integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.store_purchases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_purchases FROM anon, authenticated;
CREATE OR REPLACE FUNCTION public.credit_store_purchase(p_user uuid, p_transaction text, p_product text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_coins integer := CASE p_product WHEN 'zest_coins_100' THEN 100 WHEN 'zest_coins_550' THEN 550
  WHEN 'zest_coins_1400' THEN 1400 WHEN 'zest_coins_3750' THEN 3750 END;
BEGIN
  IF v_coins IS NULL THEN RAISE EXCEPTION 'Unbekanntes Produkt'; END IF;
  INSERT INTO public.store_purchases VALUES (p_transaction, p_user, p_product, v_coins) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.profiles SET coins = coins + v_coins WHERE id = p_user;
  INSERT INTO public.transactions (user_id, amount, type, description) VALUES (p_user, v_coins, 'purchase', 'Coins gekauft');
  RETURN true;
END; $$;

-- Profilbilder: öffentlich lesbar, schreiben nur in den eigenen Ordner
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true) ON CONFLICT (id) DO NOTHING;
DO $do$ BEGIN
  UPDATE storage.buckets SET file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/heic']
  WHERE id = 'avatars';
EXCEPTION WHEN undefined_column THEN NULL; END $do$;
CREATE POLICY avatars_select_own ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatars_insert_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY avatars_delete_own ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

REVOKE EXECUTE ON FUNCTION public.send_push(uuid[],text,text,uuid), public.bet_people(public.bets), public.on_bet_push(),
  public.on_bet_end_push(), public.notify_due_bets(), public.blocked_between(uuid,uuid), public.guard_blocked_duel(),
  public.guard_blocked_pool(), public.credit_store_purchase(uuid,text,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_store_purchase(uuid,text,text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.set_push(boolean,text), public.clear_push_token(), public.set_block(uuid,boolean),
  public.report_content(uuid,uuid,text), public.delete_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_push(boolean,text), public.clear_push_token(), public.set_block(uuid,boolean),
  public.report_content(uuid,uuid,text), public.delete_account() TO authenticated;
