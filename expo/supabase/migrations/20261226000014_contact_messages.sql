-- Kontaktformular: angemeldete Nutzer dürfen nur einfügen; lesen nur der Admin (Supabase-Dashboard / Service-Role)
CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (length(email) <= 200 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 150),
  message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_messages FROM anon, authenticated;
GRANT INSERT (name, email, subject, message) ON public.contact_messages TO authenticated;
CREATE POLICY contact_insert_own ON public.contact_messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- Spam-Schutz: höchstens 5 Nachrichten pro Stunde
CREATE OR REPLACE FUNCTION public.limit_contact_messages()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.contact_messages WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'Zu viele Nachrichten';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER contact_limit BEFORE INSERT ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.limit_contact_messages();
