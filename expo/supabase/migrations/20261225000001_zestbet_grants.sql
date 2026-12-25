-- Tabellen-Berechtigungen für die API-Rollen (RLS bleibt die eigentliche Steuerung)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT UPDATE ON public.profiles TO authenticated;

GRANT SELECT ON public.bets TO anon, authenticated;
GRANT INSERT, UPDATE ON public.bets TO authenticated;

GRANT SELECT, INSERT ON public.transactions TO anon, authenticated;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
