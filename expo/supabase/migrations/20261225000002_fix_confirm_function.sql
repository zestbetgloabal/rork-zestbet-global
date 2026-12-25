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
  v_winner_id uuid;
  v_loser_id uuid;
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
