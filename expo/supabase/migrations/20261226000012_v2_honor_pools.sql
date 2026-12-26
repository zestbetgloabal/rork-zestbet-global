-- V2: Charity raus (alte Spalten bleiben ungenutzt), Şeref-Wetten, Gruppentopf, Streitfälle,
-- Crew-Admin, Tagesbonus, Crew-Rangliste

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS honor_wins integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_daily_bonus date;

ALTER TABLE public.bets
  ADD COLUMN IF NOT EXISTS stake_type text NOT NULL DEFAULT 'coins' CHECK (stake_type IN ('coins','honor','honor_stake')),
  ADD COLUMN IF NOT EXISTS forfeit text,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'duel' CHECK (kind IN ('duel','pool')),
  ADD COLUMN IF NOT EXISTS pool_options text[],
  ADD COLUMN IF NOT EXISTS pool_result text,
  ADD COLUMN IF NOT EXISTS creator_claim text,
  ADD COLUMN IF NOT EXISTS opponent_claim text,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS disputed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE TABLE public.pool_entries (
  bet_id uuid NOT NULL REFERENCES public.bets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (bet_id, user_id)
);
CREATE TABLE public.bet_winners (
  bet_id uuid NOT NULL REFERENCES public.bets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  payout integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bet_id, user_id)
);
CREATE TABLE public.honor_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bet_id uuid NOT NULL REFERENCES public.bets(id) ON DELETE CASCADE,
  debtor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  creditor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz
);

UPDATE public.bets SET completed_at = created_at WHERE status = 'completed' AND completed_at IS NULL;
INSERT INTO public.bet_winners (bet_id, user_id, payout)
  SELECT id, winner_id, stake * 2 - coalesce(charity_amount, 0) FROM public.bets
  WHERE status = 'completed' AND winner_id IS NOT NULL ON CONFLICT DO NOTHING;

-- Lese-Regeln (Funktionen, damit sich die Regeln nicht gegenseitig rekursiv aufrufen)
CREATE OR REPLACE FUNCTION public.is_pool_participant(p_bet uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.pool_entries WHERE bet_id = p_bet AND user_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION public.can_see_bet(p_bet uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.bets b WHERE b.id = p_bet AND (
  b.visibility = 'public' OR auth.uid() = b.creator_id OR auth.uid() = b.opponent_id
  OR (b.visibility = 'crew' AND public.is_crew_member(b.crew_id)) OR public.is_pool_participant(b.id))) $$;

DROP POLICY IF EXISTS bets_select ON public.bets;
CREATE POLICY bets_select ON public.bets FOR SELECT
  USING (visibility = 'public' OR auth.uid() = creator_id OR auth.uid() = opponent_id
         OR (visibility = 'crew' AND public.is_crew_member(crew_id)) OR public.is_pool_participant(id));

ALTER TABLE public.pool_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bet_winners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.honor_debts ENABLE ROW LEVEL SECURITY;
CREATE POLICY pool_entries_select ON public.pool_entries FOR SELECT USING (public.can_see_bet(bet_id));
CREATE POLICY bet_winners_select ON public.bet_winners FOR SELECT USING (public.can_see_bet(bet_id));
CREATE POLICY honor_debts_select ON public.honor_debts FOR SELECT USING (
  auth.uid() = debtor_id OR auth.uid() = creditor_id
  OR EXISTS (SELECT 1 FROM public.bets b WHERE b.id = bet_id AND b.crew_id IS NOT NULL AND public.is_crew_member(b.crew_id)));
REVOKE ALL ON public.pool_entries, public.bet_winners, public.honor_debts FROM anon, authenticated;
GRANT SELECT ON public.pool_entries, public.bet_winners, public.honor_debts TO authenticated;

-- Admin = Gründer, solange er Mitglied ist
CREATE OR REPLACE FUNCTION public.crew_admin(p_crew uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT c.creator_id FROM public.crews c JOIN public.crew_members m ON m.crew_id = c.id AND m.user_id = c.creator_id WHERE c.id = p_crew $$;

-- Intern: Abbruch mit Rückgabe aller Einsätze (Aufrufer hat die Zeile gesperrt)
CREATE OR REPLACE FUNCTION public.refund_bet(p_bet uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets; u uuid;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = p_bet;
  UPDATE public.bets SET status = 'cancelled' WHERE id = p_bet;
  IF b.stake <= 0 THEN RETURN; END IF;
  FOR u IN
    SELECT e.user_id FROM public.pool_entries e WHERE e.bet_id = p_bet AND b.kind = 'pool'
    UNION ALL SELECT b.creator_id WHERE b.kind = 'duel' AND b.creator_id IS NOT NULL
    UNION ALL SELECT b.opponent_id WHERE b.kind = 'duel' AND b.opponent_id IS NOT NULL
  LOOP
    UPDATE public.profiles SET coins = coins + b.stake WHERE id = u;
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (u, b.stake, 'refund', p_reason || ': ' || b.title);
  END LOOP;
END;
$$;

-- Intern: Duell abschließen, Gewinner bekommt 100 % des Pots
CREATE OR REPLACE FUNCTION public.finish_duel(p_bet uuid, p_result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets; v_win uuid; v_lose uuid; v_pot integer;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = p_bet;
  v_win := CASE WHEN p_result = 'creator_won' THEN b.creator_id ELSE b.opponent_id END;
  v_lose := CASE WHEN p_result = 'creator_won' THEN b.opponent_id ELSE b.creator_id END;
  v_pot := b.stake * 2;
  UPDATE public.bets SET status = 'completed', result = p_result, winner_id = v_win, completed_at = now() WHERE id = p_bet;
  UPDATE public.profiles SET coins = coins + v_pot, wins = wins + 1, total_bets = total_bets + 1,
    honor_wins = honor_wins + CASE WHEN b.stake_type = 'coins' THEN 0 ELSE 1 END WHERE id = v_win;
  UPDATE public.profiles SET total_bets = total_bets + 1 WHERE id = v_lose;
  INSERT INTO public.bet_winners (bet_id, user_id, payout) VALUES (p_bet, v_win, v_pot);
  IF v_pot > 0 THEN
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (v_win, v_pot, 'bet_won', 'Gewonnen: ' || b.title);
  END IF;
  IF b.stake_type = 'honor_stake' THEN
    INSERT INTO public.honor_debts (bet_id, debtor_id, creditor_id, item) VALUES (p_bet, v_lose, v_win, b.forfeit);
  END IF;
END;
$$;

-- Intern: Gruppentopf gleichmäßig unter den richtigen Tipps aufteilen
CREATE OR REPLACE FUNCTION public.finish_pool(p_bet uuid, p_result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b public.bets; n integer; w integer; v_pot integer; v_pay integer; i integer := 0;
  r record; winners uuid[];
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = p_bet;
  SELECT count(*), count(*) FILTER (WHERE tip = p_result) INTO n, w FROM public.pool_entries WHERE bet_id = p_bet;
  IF n < 2 OR w = 0 THEN
    UPDATE public.bets SET pool_result = p_result WHERE id = p_bet;
    PERFORM public.refund_bet(p_bet, 'Kein Gewinner');
    RETURN;
  END IF;
  SELECT array_agg(user_id ORDER BY created_at) INTO winners FROM public.pool_entries WHERE bet_id = p_bet AND tip = p_result;
  v_pot := b.stake * n;
  UPDATE public.bets SET status = 'completed', pool_result = p_result, winner_id = winners[1], completed_at = now() WHERE id = p_bet;
  FOR k IN 1..w LOOP
    v_pay := v_pot / w + CASE WHEN k <= v_pot % w THEN 1 ELSE 0 END;
    UPDATE public.profiles SET coins = coins + v_pay, wins = wins + 1, total_bets = total_bets + 1,
      honor_wins = honor_wins + CASE WHEN b.stake_type = 'coins' THEN 0 ELSE 1 END WHERE id = winners[k];
    INSERT INTO public.bet_winners (bet_id, user_id, payout) VALUES (p_bet, winners[k], v_pay);
    IF v_pay > 0 THEN
      INSERT INTO public.transactions (user_id, amount, type, description)
      VALUES (winners[k], v_pay, 'bet_won', 'Gruppentopf gewonnen: ' || b.title);
    END IF;
  END LOOP;
  FOR r IN SELECT user_id FROM public.pool_entries WHERE bet_id = p_bet AND tip <> p_result ORDER BY created_at LOOP
    UPDATE public.profiles SET total_bets = total_bets + 1 WHERE id = r.user_id;
    IF b.stake_type = 'honor_stake' THEN
      INSERT INTO public.honor_debts (bet_id, debtor_id, creditor_id, item)
      VALUES (p_bet, r.user_id, winners[1 + i % w], b.forfeit);
      i := i + 1;
    END IF;
  END LOOP;
END;
$$;

DROP FUNCTION IF EXISTS public.create_zest_bet(text,text,text,integer,timestamptz,text,uuid);
CREATE FUNCTION public.create_zest_bet(
  p_title text, p_description text, p_category text, p_stake integer, p_expires_at timestamptz, p_visibility text,
  p_crew_id uuid DEFAULT NULL, p_stake_type text DEFAULT 'coins', p_forfeit text DEFAULT NULL,
  p_kind text DEFAULT 'duel', p_options text[] DEFAULT NULL, p_tip text DEFAULT NULL)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_coins integer; v_code text; v_id uuid; v_stake integer; v_options text[]; v_forfeit text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF coalesce(trim(p_title), '') = '' THEN RAISE EXCEPTION 'Titel fehlt'; END IF;
  IF p_stake_type IS NULL OR p_stake_type NOT IN ('coins','honor','honor_stake') THEN RAISE EXCEPTION 'Ungültiger Einsatz'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('duel','pool') THEN RAISE EXCEPTION 'Ungültige Wettart'; END IF;
  IF p_visibility IS NULL OR p_visibility NOT IN ('public','private','crew') THEN RAISE EXCEPTION 'Ungültige Sichtbarkeit'; END IF;
  IF p_visibility = 'crew' AND (p_crew_id IS NULL OR NOT public.is_crew_member(p_crew_id)) THEN
    RAISE EXCEPTION 'Wähle eine deiner Crews';
  END IF;
  IF p_expires_at IS NULL OR p_expires_at <= now() THEN RAISE EXCEPTION 'Das Ablaufdatum muss in der Zukunft liegen'; END IF;
  v_stake := CASE WHEN p_stake_type = 'coins' THEN p_stake ELSE 0 END;
  IF p_stake_type = 'coins' AND (v_stake IS NULL OR v_stake < 5) THEN RAISE EXCEPTION 'Mindestens 5 Zest-Coins erforderlich'; END IF;
  IF p_stake_type = 'honor_stake' THEN
    v_forfeit := trim(coalesce(p_forfeit, ''));
    IF char_length(v_forfeit) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Gib den Einsatz an (höchstens 60 Zeichen)'; END IF;
  END IF;
  IF p_kind = 'pool' THEN
    IF p_visibility <> 'crew' THEN RAISE EXCEPTION 'Gruppentopf gibt es nur in Crews'; END IF;
    SELECT array_agg(o ORDER BY pos) INTO v_options FROM (
      SELECT trim(x) AS o, min(n) AS pos FROM unnest(p_options) WITH ORDINALITY AS t(x, n)
      WHERE char_length(trim(x)) BETWEEN 1 AND 40 GROUP BY trim(x)) s;
    IF coalesce(cardinality(v_options), 0) NOT BETWEEN 2 AND 6 THEN RAISE EXCEPTION 'Gib 2 bis 6 verschiedene Tipps vor'; END IF;
    IF p_tip IS NULL OR NOT trim(p_tip) = ANY (v_options) THEN RAISE EXCEPTION 'Wähle deinen eigenen Tipp'; END IF;
  END IF;
  SELECT coins INTO v_coins FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF v_coins IS NULL OR v_coins < v_stake THEN RAISE EXCEPTION 'Nicht genug Coins'; END IF;
  IF p_visibility = 'private' THEN v_code := public.new_invite_code(); END IF;

  INSERT INTO public.bets (title, description, category, stake, creator_id, status, expires_at, visibility, invite_code,
    crew_id, stake_type, forfeit, kind, pool_options)
  VALUES (trim(p_title), p_description, p_category, v_stake, auth.uid(),
    CASE WHEN p_kind = 'pool' THEN 'active' ELSE 'pending' END, p_expires_at, p_visibility, v_code,
    CASE WHEN p_visibility = 'crew' THEN p_crew_id END, p_stake_type, v_forfeit, p_kind, v_options)
  RETURNING id INTO v_id;
  IF p_kind = 'pool' THEN
    INSERT INTO public.pool_entries (bet_id, user_id, tip) VALUES (v_id, auth.uid(), trim(p_tip));
  END IF;
  IF v_stake > 0 THEN
    UPDATE public.profiles SET coins = coins - v_stake WHERE id = auth.uid();
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (auth.uid(), -v_stake, 'bet_placed', 'Wette erstellt: ' || trim(p_title));
  END IF;
  RETURN json_build_object('id', v_id, 'invite_code', v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_zest_bet(bet_id uuid, p_code text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b record; v_coins integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND
     OR (b.visibility = 'private' AND b.invite_code IS DISTINCT FROM upper(trim(p_code)))
     OR (b.visibility = 'crew' AND NOT public.is_crew_member(b.crew_id)) THEN
    RAISE EXCEPTION 'Wette nicht gefunden';
  END IF;
  IF b.kind <> 'duel' OR b.status <> 'pending' OR b.opponent_id IS NOT NULL THEN RAISE EXCEPTION 'Wette ist nicht mehr offen'; END IF;
  IF b.expires_at IS NOT NULL AND b.expires_at <= now() THEN RAISE EXCEPTION 'Wette ist abgelaufen'; END IF;
  IF auth.uid() = b.creator_id THEN RAISE EXCEPTION 'Eigene Wette kann nicht beigetreten werden'; END IF;
  SELECT coins INTO v_coins FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profil nicht gefunden'; END IF;
  IF v_coins < b.stake THEN RAISE EXCEPTION 'Nicht genug Coins: % benötigt, % vorhanden', b.stake, v_coins; END IF;
  UPDATE public.bets SET opponent_id = auth.uid(), status = 'active' WHERE id = bet_id;
  IF b.stake > 0 THEN
    UPDATE public.profiles SET coins = coins - b.stake WHERE id = auth.uid();
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (auth.uid(), -b.stake, 'bet_placed', 'Wette angenommen: ' || b.title);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_pool(p_bet uuid, p_tip text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets; v_coins integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = p_bet FOR UPDATE;
  IF NOT FOUND OR b.kind <> 'pool' OR NOT public.is_crew_member(b.crew_id) THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status <> 'active' OR b.expires_at <= now() THEN RAISE EXCEPTION 'Tippabgabe ist geschlossen'; END IF;
  IF p_tip IS NULL OR NOT p_tip = ANY (b.pool_options) THEN RAISE EXCEPTION 'Ungültiger Tipp'; END IF;
  IF public.is_pool_participant(p_bet) THEN RAISE EXCEPTION 'Du hast schon getippt'; END IF;
  SELECT coins INTO v_coins FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF v_coins < b.stake THEN RAISE EXCEPTION 'Nicht genug Coins: % benötigt, % vorhanden', b.stake, v_coins; END IF;
  INSERT INTO public.pool_entries (bet_id, user_id, tip) VALUES (p_bet, auth.uid(), p_tip);
  IF b.stake > 0 THEN
    UPDATE public.profiles SET coins = coins - b.stake WHERE id = auth.uid();
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (auth.uid(), -b.stake, 'bet_placed', 'Gruppentopf: ' || b.title);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_zest_bet(bet_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b record;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS DISTINCT FROM b.creator_id THEN RAISE EXCEPTION 'Nur der Ersteller darf stornieren'; END IF;
  IF NOT (b.status = 'pending' OR (b.kind = 'pool' AND b.status = 'active'
          AND (SELECT count(*) FROM public.pool_entries e WHERE e.bet_id = b.id) <= 1)) THEN
    RAISE EXCEPTION 'Wette ist nicht mehr offen';
  END IF;
  PERFORM public.refund_bet(b.id, 'Wette storniert');
END;
$$;

-- Duell: beide melden ihr Ergebnis getrennt
DROP FUNCTION IF EXISTS public.submit_zest_result(uuid, text);
DROP FUNCTION IF EXISTS public.confirm_zest_result(uuid, text);
CREATE OR REPLACE FUNCTION public.report_result(p_bet uuid, p_result text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets;
BEGIN
  IF p_result IS NULL OR p_result NOT IN ('creator_won','opponent_won') THEN RAISE EXCEPTION 'Ungültiges Ergebnis'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = p_bet FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR (auth.uid() IS DISTINCT FROM b.creator_id AND auth.uid() IS DISTINCT FROM b.opponent_id) THEN
    RAISE EXCEPTION 'Nur Teilnehmer dürfen Ergebnisse eintragen';
  END IF;
  IF b.kind <> 'duel' OR b.status NOT IN ('active','waiting_result','disputed') THEN RAISE EXCEPTION 'Wette ist nicht aktiv'; END IF;
  IF auth.uid() = b.creator_id THEN b.creator_claim := p_result; ELSE b.opponent_claim := p_result; END IF;
  UPDATE public.bets SET creator_claim = b.creator_claim, opponent_claim = b.opponent_claim,
    claimed_at = coalesce(claimed_at, now()) WHERE id = p_bet;
  IF b.creator_claim = b.opponent_claim THEN
    PERFORM public.finish_duel(p_bet, p_result);
    RETURN 'completed';
  ELSIF b.creator_claim IS NOT NULL AND b.opponent_claim IS NOT NULL THEN
    UPDATE public.bets SET status = 'disputed', disputed_at = coalesce(disputed_at, now()) WHERE id = p_bet;
    RETURN 'disputed';
  END IF;
  IF b.status <> 'disputed' THEN UPDATE public.bets SET status = 'waiting_result' WHERE id = p_bet; END IF;
  RETURN 'waiting_result';
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide(p_bet uuid, p_result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets;
BEGIN
  IF p_result IS NULL OR p_result NOT IN ('creator_won','opponent_won') THEN RAISE EXCEPTION 'Ungültiges Ergebnis'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = p_bet FOR UPDATE;
  IF NOT FOUND OR b.crew_id IS NULL OR auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM public.crew_admin(b.crew_id) THEN
    RAISE EXCEPTION 'Nur der Crew-Admin darf entscheiden';
  END IF;
  IF auth.uid() = b.creator_id OR auth.uid() = b.opponent_id THEN RAISE EXCEPTION 'Du bist selbst Teilnehmer dieser Wette'; END IF;
  IF b.status <> 'disputed' OR b.disputed_at + interval '48 hours' <= now() THEN RAISE EXCEPTION 'Hier ist nichts zu entscheiden'; END IF;
  PERFORM public.finish_duel(p_bet, p_result);
END;
$$;

-- Gruppentopf: Ergebnis trägt der Admin ein (ohne Admin der Ersteller), nach Ablauf
CREATE OR REPLACE FUNCTION public.decide_pool(p_bet uuid, p_result text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = p_bet FOR UPDATE;
  IF NOT FOUND OR b.kind <> 'pool' OR auth.uid() IS NULL
     OR auth.uid() IS DISTINCT FROM coalesce(public.crew_admin(b.crew_id), b.creator_id) THEN
    RAISE EXCEPTION 'Du darfst hier nicht entscheiden';
  END IF;
  IF b.status <> 'active' OR b.expires_at + interval '48 hours' <= now() THEN RAISE EXCEPTION 'Hier ist nichts zu entscheiden'; END IF;
  IF b.expires_at > now() THEN RAISE EXCEPTION 'Erst nach Ablauf der Wette'; END IF;
  IF p_result IS NULL OR NOT p_result = ANY (b.pool_options) THEN RAISE EXCEPTION 'Ungültiges Ergebnis'; END IF;
  PERFORM public.finish_pool(p_bet, p_result);
END;
$$;

-- Fristen anwenden
CREATE OR REPLACE FUNCTION public.settle_due_bets()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets; n integer := 0;
BEGIN
  FOR b IN SELECT * FROM public.bets x WHERE
      (x.status = 'pending' AND x.expires_at <= now())
      OR (x.kind = 'duel' AND x.status = 'active' AND coalesce(x.expires_at, x.created_at + interval '7 days') + interval '7 days' <= now())
      OR (x.status = 'waiting_result' AND x.claimed_at + interval '48 hours' <= now())
      OR (x.status = 'disputed' AND x.disputed_at + interval '48 hours' <= now())
      OR (x.kind = 'pool' AND x.status = 'active' AND (x.expires_at + interval '48 hours' <= now()
          OR (x.expires_at <= now() AND (SELECT count(*) FROM public.pool_entries e WHERE e.bet_id = x.id) < 2)))
    FOR UPDATE SKIP LOCKED
  LOOP
    IF b.status = 'waiting_result' THEN
      UPDATE public.bets SET status = 'disputed', disputed_at = now() WHERE id = b.id;
    ELSE
      PERFORM public.refund_bet(b.id, 'Frist abgelaufen');
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_honor_debt(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.honor_debts SET redeemed_at = now() WHERE id = p_id AND creditor_id = auth.uid() AND redeemed_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nur der Gewinner kann das als eingelöst markieren'; END IF;
END;
$$;

-- Intern: offene, nicht angenommene Crew-Wetten eines Ausgeschiedenen stornieren
CREATE OR REPLACE FUNCTION public.drop_member(p_crew uuid, p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record;
BEGIN
  DELETE FROM public.crew_members WHERE crew_id = p_crew AND user_id = p_user;
  IF NOT FOUND THEN RETURN; END IF;
  FOR r IN SELECT id FROM public.bets WHERE crew_id = p_crew AND creator_id = p_user AND status = 'pending' FOR UPDATE LOOP
    PERFORM public.refund_bet(r.id, 'Crew verlassen');
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_crew(p_crew uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN PERFORM public.drop_member(p_crew, auth.uid()); END; $$;

CREATE OR REPLACE FUNCTION public.remove_member(p_crew uuid, p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM public.crew_admin(p_crew) THEN RAISE EXCEPTION 'Nur der Crew-Admin darf das'; END IF;
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'Nutze dafür „Crew verlassen“'; END IF;
  PERFORM public.drop_member(p_crew, p_user);
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_crew_code(p_crew uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_code text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM public.crew_admin(p_crew) THEN RAISE EXCEPTION 'Nur der Crew-Admin darf das'; END IF;
  LOOP
    v_code := 'CREW-' || substr(public.new_invite_code(), 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.crews WHERE invite_code = v_code);
  END LOOP;
  UPDATE public.crews SET invite_code = v_code WHERE id = p_crew;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_daily_bonus()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  UPDATE public.profiles SET coins = coins + 50, last_daily_bonus = v_today
  WHERE id = auth.uid() AND (last_daily_bonus IS NULL OR last_daily_bonus < v_today);
  IF NOT FOUND THEN RETURN 0; END IF;
  INSERT INTO public.transactions (user_id, amount, type, description) VALUES (auth.uid(), 50, 'daily_bonus', 'Täglicher Bonus');
  RETURN 50;
END;
$$;

CREATE OR REPLACE FUNCTION public.crew_ranking(p_crew uuid, p_month boolean DEFAULT false)
RETURNS TABLE (user_id uuid, username text, avatar_url text, wins integer, honor_wins integer, net_coins integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH done AS (
    SELECT b.* FROM public.bets b WHERE b.crew_id = p_crew AND b.status = 'completed'
      AND (NOT p_month OR b.completed_at >= date_trunc('month', now() AT TIME ZONE 'Europe/Berlin') AT TIME ZONE 'Europe/Berlin')
  ), played AS (
    SELECT d.id, d.stake, d.stake_type, u.uid FROM done d CROSS JOIN LATERAL (
      SELECT e.user_id AS uid FROM public.pool_entries e WHERE e.bet_id = d.id
      UNION SELECT d.creator_id WHERE d.kind = 'duel'
      UNION SELECT d.opponent_id WHERE d.kind = 'duel') u
  )
  SELECT p.id, p.username::text, p.avatar_url::text,
    count(w.user_id)::int,
    count(w.user_id) FILTER (WHERE pl.stake_type <> 'coins')::int,
    coalesce(sum(coalesce(w.payout, 0) - pl.stake), 0)::int
  FROM public.crew_members m
  JOIN public.profiles p ON p.id = m.user_id
  LEFT JOIN played pl ON pl.uid = m.user_id
  LEFT JOIN public.bet_winners w ON w.bet_id = pl.id AND w.user_id = pl.uid
  WHERE m.crew_id = p_crew AND public.is_crew_member(p_crew)
  GROUP BY p.id, p.username, p.avatar_url
  ORDER BY 4 DESC, 5 DESC, 6 DESC, 2
$$;

REVOKE EXECUTE ON FUNCTION public.refund_bet(uuid,text), public.finish_duel(uuid,text), public.finish_pool(uuid,text),
  public.drop_member(uuid,uuid), public.crew_admin(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_zest_bet(text,text,text,integer,timestamptz,text,uuid,text,text,text,text[],text),
  public.join_pool(uuid,text), public.report_result(uuid,text), public.admin_decide(uuid,text), public.decide_pool(uuid,text),
  public.settle_due_bets(), public.redeem_honor_debt(uuid), public.remove_member(uuid,uuid), public.regenerate_crew_code(uuid),
  public.claim_daily_bonus(), public.crew_ranking(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_zest_bet(text,text,text,integer,timestamptz,text,uuid,text,text,text,text[],text),
  public.join_pool(uuid,text), public.report_result(uuid,text), public.admin_decide(uuid,text), public.decide_pool(uuid,text),
  public.settle_due_bets(), public.redeem_honor_debt(uuid), public.remove_member(uuid,uuid), public.regenerate_crew_code(uuid),
  public.claim_daily_bonus(), public.crew_ranking(uuid,boolean) TO authenticated;
-- von Lese-Regeln aufgerufen, ohne Anmeldung immer false
GRANT EXECUTE ON FUNCTION public.is_pool_participant(uuid), public.can_see_bet(uuid) TO anon, authenticated;

-- Fristen auch ohne geöffnete App anwenden
DO $do$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule('settle-due-bets', '*/10 * * * *', 'SELECT public.settle_due_bets()');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron nicht verfügbar: %', SQLERRM;
END;
$do$;
