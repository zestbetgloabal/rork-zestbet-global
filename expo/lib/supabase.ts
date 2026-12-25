import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase env vars missing: EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY');
}

// Genau EIN Client für die ganze App (native Supabase Auth, Session in AsyncStorage)
export const supabase = createClient(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);

export function translateAuthError(message: string): string {
  if (message.includes('Invalid login credentials')) return 'E-Mail oder Passwort ist falsch.';
  if (message.includes('User already registered') || message.includes('already been registered')) return 'Diese E-Mail ist bereits registriert.';
  if (message.includes('Email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail.';
  if (message.includes('Password should be at least')) return 'Passwort muss mindestens 6 Zeichen lang sein.';
  if (message.includes('rate limit') || message.includes('Too many')) return 'Zu viele Versuche. Bitte warte einen Moment.';
  if (message.includes('unable to validate email') || message.includes('invalid format')) return 'Bitte gib eine gültige E-Mail-Adresse ein.';
  return message;
}
