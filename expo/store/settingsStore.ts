import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { registerPush } from '@/lib/push';
import { removeAvatars } from '@/lib/avatar';

export interface BlockedUser {
  id: string;
  username: string;
}

interface SettingsState {
  pushEnabled: boolean;
  blocked: BlockedUser[];
  load: () => Promise<void>;
  /** Beim Start: Token speichern, sofern Push nicht abgeschaltet ist */
  syncPush: () => Promise<void>;
  /** Gibt ggf. einen Hinweis zurück */
  setPush: (enabled: boolean) => Promise<string | null>;
  setBlocked: (userId: string, blocked: boolean) => Promise<string | null>;
  report: (userId: string, betId: string | null, reason: string) => Promise<string | null>;
  deleteAccount: () => Promise<string | null>;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  pushEnabled: true,
  blocked: [],

  load: async () => {
    const [push, blocks] = await Promise.all([
      supabase.from('push_settings').select('enabled').maybeSingle(),
      supabase.from('blocks').select('blocked_id'),
    ]);
    if (push.error || blocks.error) {
      console.warn('settings load failed:', push.error?.message ?? blocks.error?.message);
      return;
    }
    const ids = blocks.data.map((b) => b.blocked_id);
    const names = ids.length ? await supabase.from('profiles').select('id, username').in('id', ids) : null;
    set({
      pushEnabled: push.data?.enabled ?? true,
      blocked: ids.map((id) => ({ id, username: names?.data?.find((p) => p.id === id)?.username ?? 'Spieler' })),
    });
  },

  syncPush: async () => {
    await get().load();
    if (get().pushEnabled) await registerPush();
  },

  setPush: async (enabled) => {
    const { error } = await supabase.rpc('set_push', { p_enabled: enabled });
    if (error) return 'Die Einstellung konnte nicht gespeichert werden.';
    set({ pushEnabled: enabled });
    return enabled ? registerPush() : null;
  },

  setBlocked: async (userId, blocked) => {
    const { error } = await supabase.rpc('set_block', { p_user: userId, p_blocked: blocked });
    if (error) return error.message;
    await get().load();
    return null;
  },

  report: async (userId, betId, reason) => {
    const { error } = await supabase.rpc('report_content', { p_user: userId, p_bet: betId as string, p_reason: reason });
    return error ? error.message : null;
  },

  deleteAccount: async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return 'Bitte melde dich neu an.';
      await removeAvatars(userId);
      const { error } = await supabase.rpc('delete_account');
      if (error) throw error;
      return null;
    } catch (e) {
      console.warn('deleteAccount failed:', e);
      return 'Dein Konto wurde nicht gelöscht. Bitte versuche es erneut.';
    }
  },

  reset: () => set({ pushEnabled: true, blocked: [] }),
}));
