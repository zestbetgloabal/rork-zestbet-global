-- Crews: geschlossene Freundesgruppen
CREATE TABLE public.crews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 30),
  invite_code text NOT NULL UNIQUE,
  creator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.crew_members (
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (crew_id, user_id)
);
CREATE INDEX crew_members_user_idx ON public.crew_members(user_id);

ALTER TABLE public.bets ADD COLUMN crew_id uuid REFERENCES public.crews(id);
CREATE INDEX bets_crew_idx ON public.bets(crew_id);
ALTER TABLE public.bets DROP CONSTRAINT IF EXISTS bets_visibility_check;
ALTER TABLE public.bets ADD CONSTRAINT bets_visibility_check CHECK (visibility IN ('public','private','crew'));
ALTER TABLE public.bets ADD CONSTRAINT bets_crew_check CHECK ((visibility = 'crew') = (crew_id IS NOT NULL));

CREATE OR REPLACE FUNCTION public.is_crew_member(p_crew uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.crew_members WHERE crew_id = p_crew AND user_id = auth.uid()) $$;

ALTER TABLE public.crews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY crews_select ON public.crews FOR SELECT USING (public.is_crew_member(id));
CREATE POLICY crew_members_select ON public.crew_members FOR SELECT USING (public.is_crew_member(crew_id));
REVOKE ALL ON public.crews, public.crew_members FROM anon, authenticated;
GRANT SELECT ON public.crews, public.crew_members TO authenticated;

DROP POLICY IF EXISTS bets_select ON public.bets;
CREATE POLICY bets_select ON public.bets FOR SELECT
  USING (visibility = 'public' OR auth.uid() = creator_id OR auth.uid() = opponent_id
         OR (visibility = 'crew' AND public.is_crew_member(crew_id)));

CREATE OR REPLACE FUNCTION public.create_crew(p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_code text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  IF char_length(trim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 30 THEN
    RAISE EXCEPTION 'Der Name braucht 2 bis 30 Zeichen';
  END IF;
  LOOP
    v_code := 'CREW-' || substr(public.new_invite_code(), 6);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.crews WHERE invite_code = v_code);
  END LOOP;
  INSERT INTO public.crews (name, invite_code, creator_id) VALUES (trim(p_name), v_code, auth.uid()) RETURNING id INTO v_id;
  INSERT INTO public.crew_members (crew_id, user_id) VALUES (v_id, auth.uid());
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_crew(p_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT id INTO v_id FROM public.crews WHERE invite_code = upper(trim(p_code));
  IF v_id IS NULL THEN RAISE EXCEPTION 'Keine Crew mit diesem Code'; END IF;
  INSERT INTO public.crew_members (crew_id, user_id) VALUES (v_id, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_crew(p_crew uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  DELETE FROM public.crew_members WHERE crew_id = p_crew AND user_id = auth.uid();
END;
$$;

DROP FUNCTION public.create_zest_bet(text,text,text,integer,timestamptz,text);
CREATE FUNCTION public.create_zest_bet(
  p_title text, p_description text, p_category text, p_stake integer, p_expires_at timestamptz, p_visibility text,
  p_crew_id uuid DEFAULT NULL)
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
  IF p_visibility IS NULL OR p_visibility NOT IN ('public','private','crew') THEN RAISE EXCEPTION 'Ungültige Sichtbarkeit'; END IF;
  IF p_visibility = 'crew' AND (p_crew_id IS NULL OR NOT public.is_crew_member(p_crew_id)) THEN
    RAISE EXCEPTION 'Wähle eine deiner Crews';
  END IF;
  SELECT coins INTO v_coins FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF v_coins IS NULL OR v_coins < p_stake THEN RAISE EXCEPTION 'Nicht genug Coins'; END IF;
  IF p_visibility = 'private' THEN v_code := public.new_invite_code(); END IF;

  UPDATE public.profiles SET coins = coins - p_stake WHERE id = auth.uid();
  INSERT INTO public.bets (title, description, category, stake, creator_id, status, expires_at, visibility, invite_code, crew_id)
  VALUES (trim(p_title), p_description, p_category, p_stake, auth.uid(), 'pending', p_expires_at, p_visibility, v_code,
          CASE WHEN p_visibility = 'crew' THEN p_crew_id END)
  RETURNING id INTO v_id;
  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (auth.uid(), -p_stake, 'bet_placed', 'Wette erstellt: ' || trim(p_title));
  RETURN json_build_object('id', v_id, 'invite_code', v_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_zest_bet(bet_id uuid, p_code text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
  p record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND
     OR (b.visibility = 'private' AND b.invite_code IS DISTINCT FROM upper(trim(p_code)))
     OR (b.visibility = 'crew' AND NOT public.is_crew_member(b.crew_id)) THEN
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

REVOKE EXECUTE ON FUNCTION public.create_crew(text), public.join_crew(text), public.leave_crew(uuid),
  public.create_zest_bet(text,text,text,integer,timestamptz,text,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_crew(text), public.join_crew(text), public.leave_crew(uuid),
  public.create_zest_bet(text,text,text,integer,timestamptz,text,uuid) TO authenticated;
-- wird von den Lese-Regeln aufgerufen, liefert ohne Anmeldung immer false
GRANT EXECUTE ON FUNCTION public.is_crew_member(uuid) TO anon, authenticated;
