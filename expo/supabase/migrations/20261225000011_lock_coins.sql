-- Coin-Stand und Verlauf nur noch über geprüfte Funktionen änderbar

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (username, avatar_url, bio) ON public.profiles TO authenticated;
DROP POLICY IF EXISTS "Nutzer dürfen eigenes Profil bearbeiten" ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM anon, authenticated;
DROP POLICY IF EXISTS transactions_insert_own ON public.transactions;

-- Simulierter Coin-Kauf: Mengen stehen fest auf dem Server
CREATE OR REPLACE FUNCTION public.buy_coin_package(p_package text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_amount integer;
  v_coins integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Bitte zuerst anmelden'; END IF;
  v_amount := CASE p_package WHEN 'pkg-1' THEN 100 WHEN 'pkg-2' THEN 550 WHEN 'pkg-3' THEN 1400 WHEN 'pkg-4' THEN 3750 END;
  IF v_amount IS NULL THEN RAISE EXCEPTION 'Unbekanntes Paket'; END IF;
  UPDATE public.profiles SET coins = coins + v_amount WHERE id = auth.uid() RETURNING coins INTO v_coins;
  IF v_coins IS NULL THEN RAISE EXCEPTION 'Profil nicht gefunden'; END IF;
  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (auth.uid(), v_amount, 'purchase', 'Coins aufgeladen (simuliert)');
  RETURN v_coins;
END;
$$;

-- Zeile sperren, damit eine abgeschlossene Wette nicht erneut geöffnet werden kann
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
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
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

DROP FUNCTION IF EXISTS public.confirm_zest_result(uuid);
CREATE OR REPLACE FUNCTION public.confirm_zest_result(bet_id uuid, p_result text DEFAULT NULL)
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
  v_winner_id uuid;
  v_loser_id uuid;
  winner_share integer;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status <> 'waiting_result' OR b.result IS NULL THEN
    RAISE EXCEPTION 'Kein Ergebnis zu bestätigen';
  END IF;
  -- Bestätigt wird nur das Ergebnis, das der Nutzer gesehen hat
  IF p_result IS NOT NULL AND p_result IS DISTINCT FROM b.result THEN
    RAISE EXCEPTION 'Das Ergebnis wurde inzwischen geändert';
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
    v_winner_id := CASE WHEN b.result = 'creator_won' THEN b.creator_id ELSE b.opponent_id END;
    v_loser_id := CASE WHEN b.result = 'creator_won' THEN b.opponent_id ELSE b.creator_id END;
    winner_share := charity - floor(charity / 2);

    UPDATE public.bets SET status = 'completed', winner_id = v_winner_id, charity_amount = charity WHERE id = bet_id;

    UPDATE public.profiles SET
      coins = coins + win_amount,
      wins = wins + 1,
      total_bets = total_bets + 1,
      charity_donated = charity_donated + winner_share
    WHERE id = v_winner_id;

    UPDATE public.profiles SET
      total_bets = total_bets + 1,
      charity_donated = charity_donated + floor(charity / 2)
    WHERE id = v_loser_id;

    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (v_winner_id, win_amount, 'bet_won', 'Gewonnen: ' || b.title);
    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (v_winner_id, -charity, 'charity', 'Charity-Beitrag (10%)');

    RETURN json_build_object('winner_id', v_winner_id, 'win_amount', win_amount, 'charity_amount', charity);
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.buy_coin_package(text), public.submit_zest_result(uuid,text),
  public.confirm_zest_result(uuid,text), public.handle_new_user() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.buy_coin_package(text), public.submit_zest_result(uuid,text),
  public.confirm_zest_result(uuid,text) TO authenticated;
