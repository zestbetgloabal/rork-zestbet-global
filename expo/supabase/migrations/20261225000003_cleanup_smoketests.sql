-- Aufräumen: Testdaten der Smoke-Tests entfernen
DELETE FROM public.bets WHERE title IN ('Testwette', 'Auszahlungstest', 'Auszahlungstest2');
