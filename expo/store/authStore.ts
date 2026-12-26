import { create } from 'zustand';
import { supabase, translateAuthError } from '@/lib/supabase';
import { useUserStore } from '@/store/userStore';
import { useBetStore } from '@/store/betStore';
import { useCrewStore } from '@/store/crewStore';
import { useSettingsStore } from '@/store/settingsStore';

interface AuthState {
  userId: string | null;
  email: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  _hasHydrated: boolean;
  init: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, username: string) => Promise<boolean>;
  logout: () => Promise<void>;
  /** null bei Erfolg, sonst Fehlermeldung */
  deleteAccount: () => Promise<string | null>;
  clearError: () => void;
  setHasHydrated: (state: boolean) => void;
}

/** Private und Crew-Daten dürfen nicht im nächsten Konto auftauchen */
function clearLocalData() {
  useUserStore.setState({ user: null });
  useBetStore.getState().reset();
  useCrewStore.getState().reset();
  useSettingsStore.getState().reset();
}

export const useAuthStore = create<AuthState>()((set) => ({
  userId: null,
  email: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  _hasHydrated: false,

  // Session beim App-Start wiederherstellen und auf Änderungen reagieren
  init: async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        set({
          userId: session.user.id,
          email: session.user.email ?? null,
          isAuthenticated: true,
          _hasHydrated: true,
        });
      } else {
        set({ _hasHydrated: true });
      }

      supabase.auth.onAuthStateChange((_event, newSession) => {
        if (newSession?.user) {
          set({
            userId: newSession.user.id,
            email: newSession.user.email ?? null,
            isAuthenticated: true,
          });
        } else {
          set({ userId: null, email: null, isAuthenticated: false });
        }
      });
    } catch (e) {
      console.warn('Auth init error:', e);
      set({ _hasHydrated: true });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      if (!email || !password) {
        set({ error: 'Bitte E-Mail und Passwort eingeben.', isLoading: false });
        return false;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase().trim(),
        password,
      });

      if (error) {
        set({ error: translateAuthError(error.message), isLoading: false });
        return false;
      }

      set({
        userId: data.user.id,
        email: data.user.email ?? null,
        isAuthenticated: true,
        isLoading: false,
      });
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Login fehlgeschlagen.';
      set({ error: msg, isLoading: false });
      return false;
    }
  },

  register: async (email, password, username) => {
    set({ isLoading: true, error: null });
    try {
      if (!email || !password || !username) {
        set({ error: 'Bitte alle Felder ausfüllen.', isLoading: false });
        return false;
      }

      if (password.length < 6) {
        set({ error: 'Passwort muss mindestens 6 Zeichen lang sein.', isLoading: false });
        return false;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.toLowerCase().trim(),
        password,
        options: {
          data: { username: username.trim() },
        },
      });

      if (error) {
        set({ error: translateAuthError(error.message), isLoading: false });
        return false;
      }

      if (!data.session) {
        // Bestätigungs-E-Mail ist aktiviert (aktuell: autoconfirm)
        set({ error: 'Bitte bestätige deine E-Mail und melde dich dann an.', isLoading: false });
        return false;
      }

      if (!data.user) {
        set({ error: 'Registrierung fehlgeschlagen. Bitte versuche es erneut.', isLoading: false });
        return false;
      }

      // Profil wird per DB-Trigger angelegt (100 Start-Coins)
      set({
        userId: data.user.id,
        email: data.user.email ?? null,
        isAuthenticated: true,
        isLoading: false,
      });
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Registrierung fehlgeschlagen.';
      set({ error: msg, isLoading: false });
      return false;
    }
  },

  logout: async () => {
    try {
      // dieses Gerät soll keine Mitteilungen des alten Kontos mehr bekommen
      await supabase.rpc('clear_push_token');
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Logout error:', e);
    }
    clearLocalData();
    set({ userId: null, email: null, isAuthenticated: false, error: null });
  },

  deleteAccount: async () => {
    const error = await useSettingsStore.getState().deleteAccount();
    if (error) return error;
    await supabase.auth.signOut({ scope: 'local' }).catch((e) => console.warn('Logout error:', e));
    clearLocalData();
    set({ userId: null, email: null, isAuthenticated: false, error: null });
    return null;
  },

  clearError: () => set({ error: null }),
  setHasHydrated: (state: boolean) => set({ _hasHydrated: state }),
}));
