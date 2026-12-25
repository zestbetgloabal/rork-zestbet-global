-- ZestBet: Spalten für Wette-Fluss, Profil-Trigger, Server-Funktionen

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text;

ALTER TABLE public.bets
  ADD COLUMN IF NOT EXISTS result text,
  ADD COLUMN IF NOT EXISTS creator_confirmed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS opponent_confirmed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS charity_amount integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS description text;

-- Profil automatisch bei Registrierung anlegen (100 Start-Coins sind Spalten-Default)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  u text;
BEGIN
  u := coalesce(nullif(new.raw_user_meta_data->>'username', ''), 'Spieler');
  BEGIN
    INSERT INTO public.profiles (id, username) VALUES (new.id, u);
  EXCEPTION WHEN unique_violation THEN
    INSERT INTO public.profiles (id, username)
    VALUES (new.id, u || '_' || left(replace(new.id::text, '-', ''), 4));
  END;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Wette beitreten (Gegner, nicht Ersteller, nur offene Wetten)
CREATE OR REPLACE FUNCTION public.join_zest_bet(bet_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status <> 'pending' OR b.opponent_id IS NOT NULL THEN
    RAISE EXCEPTION 'Wette ist nicht mehr offen';
  END IF;
  IF auth.uid() = b.creator_id THEN RAISE EXCEPTION 'Eigene Wette kann nicht beigetreten werden'; END IF;
  UPDATE public.bets SET opponent_id = auth.uid(), status = 'active' WHERE id = bet_id;
END;
$$;

-- Ergebnis vorschlagen (Teilnehmer)
CREATE OR REPLACE FUNCTION public.submit_zest_result(bet_id uuid, p_result text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
  is_creator boolean;
BEGIN
  IF p_result NOT IN ('creator_won', 'opponent_won') THEN RAISE EXCEPTION 'Ungültiges Ergebnis'; END IF;
  SELECT * INTO b FROM public.bets WHERE id = bet_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status NOT IN ('active', 'waiting_result') THEN RAISE EXCEPTION 'Wette ist nicht aktiv'; END IF;
  IF auth.uid() IS NULL OR auth.uid() NOT IN (b.creator_id, b.opponent_id) THEN
    RAISE EXCEPTION 'Nur Teilnehmer dürfen Ergebnisse eintragen';
  END IF;
  is_creator := (auth.uid() = b.creator_id);
  UPDATE public.bets SET
    result = p_result,
    creator_confirmed = (creator_confirmed AND is_creator) OR is_creator,
    opponent_confirmed = (opponent_confirmed AND NOT is_creator) OR NOT is_creator,
    status = 'waiting_result'
  WHERE id = bet_id;
END;
$$;

-- Ergebnis bestätigen; wenn beide bestätigt haben: Auszahlung
CREATE OR REPLACE FUNCTION public.confirm_zest_result(bet_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
  is_creator boolean;
  total_pool integer;
  charity integer;
  win_amount integer;
  winner_id uuid;
  loser_id uuid;
  winner_share integer;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status <> 'waiting_result' OR b.result IS NULL THEN
    RAISE EXCEPTION 'Kein Ergebnis zu bestätigen';
  END IF;
  IF auth.uid() IS NULL OR auth.uid() NOT IN (b.creator_id, b.opponent_id) THEN
    RAISE EXCEPTION 'Nur Teilnehmer dürfen bestätigen';
  END IF;
  is_creator := (auth.uid() = b.creator_id);

  UPDATE public.bets SET
    creator_confirmed = (creator_confirmed AND NOT is_creator) OR is_creator,
    opponent_confirmed = (opponent_confirmed AND is_creator) OR NOT is_creator
  WHERE id = bet_id;

  SELECT * INTO b FROM public.bets WHERE id = bet_id;
  IF b.creator_confirmed AND b.opponent_confirmed THEN
    total_pool := b.stake * 2;
    charity := floor(total_pool * 0.10);
    win_amount := total_pool - charity;
    winner_id := CASE WHEN b.result = 'creator_won' THEN b.creator_id ELSE b.opponent_id END;
    loser_id := CASE WHEN b.result = 'creator_won' THEN b.opponent_id ELSE b.creator_id END;
    winner_share := charity - floor(charity / 2);

    UPDATE public.bets SET status = 'completed', winner_id = winner_id, charity_amount = charity WHERE id = bet_id;

    UPDATE public.profiles SET
      coins = coins + win_amount,
      wins = wins + 1,
      total_bets = total_bets + 1,
      charity_donated = charity_donated + winner_share
    WHERE id = winner_id;

    UPDATE public.profiles SET
      total_bets = total_bets + 1,
      charity_donated = charity_donated + floor(charity / 2)
    WHERE id = loser_id;

    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (winner_id, win_amount, 'bet_won', 'Gewonnen: ' || b.title);
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (winner_id, -charity, 'charity', 'Charity-Beitrag (10%)');

    RETURN json_build_object('winner_id', winner_id, 'win_amount', win_amount, 'charity_amount', charity);
  END IF;

  RETURN NULL;
END;
$$;
