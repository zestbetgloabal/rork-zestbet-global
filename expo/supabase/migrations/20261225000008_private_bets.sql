-- Öffentliche und private Wetten
ALTER TABLE public.bets
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('public','private')),
  ADD COLUMN IF NOT EXISTS invite_code text UNIQUE;

CREATE OR REPLACE FUNCTION public.new_invite_code()
RETURNS text LANGUAGE plpgsql SET search_path = public
AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
BEGIN
  LOOP
    bytes := uuid_send(gen_random_uuid());
    code := 'ZEST-';
    FOR i IN 0..5 LOOP
      code := code || substr(alphabet, 1 + get_byte(bytes, i) % length(alphabet), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.bets WHERE invite_code = code);
  END LOOP;
  RETURN code;
END;
$$;

UPDATE public.bets SET invite_code = public.new_invite_code() WHERE visibility = 'private' AND invite_code IS NULL;

-- Sichtbarkeit: öffentlich für alle, privat nur für Teilnehmer
DROP POLICY IF EXISTS "Eingeloggte Nutzer dürfen Wetten erstellen/bearbeiten" ON public.bets;
DROP POLICY IF EXISTS "Wetten sind lesbar" ON public.bets;
DROP POLICY IF EXISTS bets_select ON public.bets;
CREATE POLICY bets_select ON public.bets FOR SELECT
  USING (visibility = 'public' OR auth.uid() = creator_id OR auth.uid() = opponent_id);
-- Änderungen nur noch über die geprüften Funktionen
REVOKE INSERT, UPDATE, DELETE ON public.bets FROM anon, authenticated;

DROP POLICY IF EXISTS "Transaktionen sind lesbar" ON public.transactions;
DROP POLICY IF EXISTS "Eingeloggte Nutzer dürfen Transaktionen anlegen" ON public.transactions;
DROP POLICY IF EXISTS transactions_select_own ON public.transactions;
DROP POLICY IF EXISTS transactions_insert_own ON public.transactions;
CREATE POLICY transactions_select_own ON public.transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY transactions_insert_own ON public.transactions FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.create_zest_bet(
  p_title text, p_description text, p_category text, p_stake integer, p_expires_at timestamptz, p_visibility text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_coins integer;
  v_code text;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF coalesce(trim(p_title), '') = '' THEN RAISE EXCEPTION 'Titel fehlt'; END IF;
  IF p_stake IS NULL OR p_stake < 5 THEN RAISE EXCEPTION 'Mindestens 5 Zest-Coins erforderlich'; END IF;
  IF p_visibility IS NULL OR p_visibility NOT IN ('public','private') THEN RAISE EXCEPTION 'Ungültige Sichtbarkeit'; END IF;
  SELECT coins INTO v_coins FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF v_coins IS NULL OR v_coins < p_stake THEN RAISE EXCEPTION 'Nicht genug Coins'; END IF;
  IF p_visibility = 'private' THEN v_code := public.new_invite_code(); END IF;

  UPDATE public.profiles SET coins = coins - p_stake WHERE id = auth.uid();
  INSERT INTO public.bets (title, description, category, stake, creator_id, status, expires_at, visibility, invite_code)
  VALUES (trim(p_title), p_description, p_category, p_stake, auth.uid(), 'pending', p_expires_at, p_visibility, v_code)
  RETURNING id INTO v_id;
  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (auth.uid(), -p_stake, 'bet_placed', 'Wette erstellt: ' || trim(p_title));
  RETURN json_build_object('id', v_id, 'invite_code', v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_zest_bet(bet_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b record;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS DISTINCT FROM b.creator_id THEN RAISE EXCEPTION 'Nur der Ersteller darf stornieren'; END IF;
  IF b.status <> 'pending' THEN RAISE EXCEPTION 'Wette ist nicht mehr offen'; END IF;
  UPDATE public.bets SET status = 'cancelled' WHERE id = bet_id;
  UPDATE public.profiles SET coins = coins + b.stake WHERE id = b.creator_id;
  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (b.creator_id, b.stake, 'refund', 'Wette storniert: ' || b.title);
END;
$$;

-- Private Wette per Code ansehen
CREATE OR REPLACE FUNCTION public.get_bet_by_code(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE b public.bets;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT * INTO b FROM public.bets WHERE invite_code = upper(trim(p_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'Kein Treffer für diesen Code'; END IF;
  IF auth.uid() IS DISTINCT FROM b.creator_id AND auth.uid() IS DISTINCT FROM b.opponent_id THEN
    IF b.status <> 'pending' OR b.opponent_id IS NOT NULL THEN RAISE EXCEPTION 'Wette ist nicht mehr offen'; END IF;
    IF b.expires_at IS NOT NULL AND b.expires_at <= now() THEN RAISE EXCEPTION 'Wette ist abgelaufen'; END IF;
  END IF;
  RETURN to_jsonb(b) || jsonb_build_object(
    'creator', (SELECT jsonb_build_object('id', id, 'username', username, 'avatar_url', avatar_url) FROM public.profiles WHERE id = b.creator_id),
    'opponent', (SELECT jsonb_build_object('id', id, 'username', username, 'avatar_url', avatar_url) FROM public.profiles WHERE id = b.opponent_id));
END;
$$;

DROP FUNCTION IF EXISTS public.join_zest_bet(uuid);
CREATE OR REPLACE FUNCTION public.join_zest_bet(bet_id uuid, p_code text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
  p record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND OR (b.visibility = 'private' AND b.invite_code IS DISTINCT FROM upper(trim(p_code))) THEN
    RAISE EXCEPTION 'Wette nicht gefunden';
  END IF;
  IF b.status <> 'pending' OR b.opponent_id IS NOT NULL THEN RAISE EXCEPTION 'Wette ist nicht mehr offen'; END IF;
  IF b.expires_at IS NOT NULL AND b.expires_at <= now() THEN RAISE EXCEPTION 'Wette ist abgelaufen'; END IF;
  IF auth.uid() = b.creator_id THEN RAISE EXCEPTION 'Eigene Wette kann nicht beigetreten werden'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profil nicht gefunden'; END IF;
  IF p.coins < b.stake THEN RAISE EXCEPTION 'Nicht genug Coins: % benötigt, % vorhanden', b.stake, p.coins; END IF;
  UPDATE public.profiles SET coins = coins - b.stake WHERE id = auth.uid();
  UPDATE public.bets SET opponent_id = auth.uid(), status = 'active' WHERE id = bet_id;
  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (auth.uid(), -b.stake, 'bet_placed', 'Wette angenommen: ' || b.title);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.new_invite_code(), public.create_zest_bet(text,text,text,integer,timestamptz,text),
  public.cancel_zest_bet(uuid), public.get_bet_by_code(text), public.join_zest_bet(uuid,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.new_invite_code() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_zest_bet(text,text,text,integer,timestamptz,text),
  public.cancel_zest_bet(uuid), public.get_bet_by_code(text), public.join_zest_bet(uuid,text) TO authenticated;
