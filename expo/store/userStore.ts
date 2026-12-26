import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { User } from '@/types';

export const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop';

interface ProfileRow {
  id: string;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  coins: number;
  wins: number;
  total_bets: number;
  honor_wins?: number;
  created_at: string | null;
}

export function mapProfile(row: ProfileRow, email: string | null): User {
  const wins = row.wins ?? 0;
  const totalBets = row.total_bets ?? 0;
  return {
    id: row.id,
    email: email ?? '',
    username: row.username ?? 'Spieler',
    avatar: row.avatar_url ?? DEFAULT_AVATAR,
    bio: row.bio ?? '',
    zestCoins: row.coins ?? 0,
    totalWins: wins,
    totalLosses: Math.max(0, totalBets - wins),
    totalBets,
    honorWins: row.honor_wins ?? 0,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

interface UserState {
  user: User | null;
  isLoading: boolean;
  loadUser: (userId: string) => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  /** Simulierter Kauf; der Server bestimmt die Menge. false = fehlgeschlagen */
  buyPackage: (packageId: string) => Promise<boolean>;
  /** Liefert die gutgeschriebenen Coins (50 einmal pro Tag, sonst 0) */
  claimDailyBonus: () => Promise<number>;
  logout: () => void;
}

export const useUserStore = create<UserState>()((set, get) => ({
  user: null,
  isLoading: false,

  loadUser: async (userId: string) => {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      if (error || !data) throw error ?? new Error('Profil nicht gefunden');
      const email = (await supabase.auth.getUser()).data.user?.email ?? null;
      set({ user: mapProfile(data, email), isLoading: false });
    } catch (e) {
      console.warn('loadUser failed:', e);
      set({ isLoading: false });
    }
  },

  updateUser: async (updates: Partial<User>) => {
    const { user } = get();
    if (!user) return;
    const patch: Record<string, unknown> = {};
    if (updates.username !== undefined) patch.username = updates.username;
    if (updates.avatar !== undefined) patch.avatar_url = updates.avatar;
    if (updates.bio !== undefined) patch.bio = updates.bio;

    set({ user: { ...user, ...updates } });

    if (Object.keys(patch).length === 0) return;
    const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
    if (error) console.warn('updateUser failed:', error.message);
  },

  buyPackage: async (packageId: string) => {
    const { user } = get();
    if (!user) return false;
    const { data, error } = await supabase.rpc('buy_coin_package', { p_package: packageId });
    if (error || typeof data !== 'number') {
      console.warn('buyPackage failed:', error?.message);
      return false;
    }
    set((state) => (state.user ? { user: { ...state.user, zestCoins: data } } : {}));
    return true;
  },

  claimDailyBonus: async () => {
    const { data, error } = await supabase.rpc('claim_daily_bonus');
    if (error) {
      console.warn('claim_daily_bonus failed:', error.message);
      return 0;
    }
    return typeof data === 'number' ? data : 0;
  },

  logout: () => {
    set({ user: null });
  },
}));
