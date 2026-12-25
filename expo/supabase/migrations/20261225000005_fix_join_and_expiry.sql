-- Fix: Beitritt zieht Einsatz beim Gegner ab + Ablauf-Status serverseitig

-- Bereits abgelaufene offene Wetten korrekt markieren
UPDATE public.bets
SET status = 'expired'
WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= now();

CREATE OR REPLACE FUNCTION public.join_zest_bet(bet_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  b record;
  p record;
BEGIN
  SELECT * INTO b FROM public.bets WHERE id = bet_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wette nicht gefunden'; END IF;
  IF b.status <> 'pending' OR b.opponent_id IS NOT NULL THEN
    RAISE EXCEPTION 'Wette ist nicht mehr offen';
  END IF;
  IF b.expires_at IS NOT NULL AND b.expires_at <= now() THEN
    UPDATE public.bets SET status = 'expired' WHERE id = bet_id;
    RAISE EXCEPTION 'Wette ist abgelaufen';
  END IF;
  IF auth.uid() IS NULL OR auth.uid() = b.creator_id THEN
    RAISE EXCEPTION 'Eigene Wette kann nicht beigetreten werden';
  END IF;

  SELECT * INTO p FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profil nicht gefunden'; END IF;
  IF p.coins < b.stake THEN
    RAISE EXCEPTION 'Nicht genug Coins: % benötigt, % vorhanden', b.stake, p.coins;
  END IF;

  UPDATE public.profiles SET coins = coins - b.stake WHERE id = auth.uid();
  UPDATE public.bets SET opponent_id = auth.uid(), status = 'active' WHERE id = bet_id;

  INSERT INTO public.transactions (user_id, amount, type, description)
  VALUES (auth.uid(), -b.stake, 'bet_placed', 'Wette angenommen: ' || b.title);
END;
$$;
