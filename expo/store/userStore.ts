import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { User, WalletTransaction } from '@/types';

export const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop';

interface ProfileRow {
  id: string;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  coins: number;
  wins: number;
  total_bets: number;
  charity_donated: number;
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
    charityContributed: row.charity_donated ?? 0,
    inviteCode: `ZEST-${row.id.replace(/-/g, '').slice(0, 5).toUpperCase()}`,
    friends: [],
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

interface UserState {
  user: User | null;
  isLoading: boolean;
  loadUser: (userId: string) => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  addCoins: (amount: number, type?: WalletTransaction['type'], description?: string) => Promise<void>;
  removeCoins: (amount: number) => Promise<boolean>;
  incrementWins: () => Promise<void>;
  incrementLosses: () => Promise<void>;
  addCharity: (amount: number) => Promise<void>;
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

  addCoins: async (amount: number, type: WalletTransaction['type'] = 'purchase', description = 'Coins aufgeladen') => {
    const { user } = get();
    if (!user) return;
    const updated = { ...user, zestCoins: user.zestCoins + amount };
    set({ user: updated });
    const { error } = await supabase
      .from('profiles')
      .update({ coins: updated.zestCoins })
      .eq('id', user.id);
    if (error) {
      console.warn('addCoins failed:', error.message);
      set({ user });
      return;
    }
    if (amount > 0) {
      await supabase.from('transactions').insert({
        user_id: user.id,
        amount,
        type,
        description,
      });
    }
  },

  removeCoins: async (amount: number) => {
    const { user } = get();
    if (!user || user.zestCoins < amount) return false;
    const updated = { ...user, zestCoins: user.zestCoins - amount };
    set({ user: updated });
    const { error } = await supabase
      .from('profiles')
      .update({ coins: updated.zestCoins })
      .eq('id', user.id);
    if (error) {
      console.warn('removeCoins failed:', error.message);
      set({ user });
      return false;
    }
    return true;
  },

  incrementWins: async () => {
    const { user } = get();
    if (!user) return;
    const updated = { ...user, totalWins: user.totalWins + 1, totalBets: user.totalBets + 1 };
    set({ user: updated });
    const { error } = await supabase
      .from('profiles')
      .update({ wins: user.totalWins + 1, total_bets: user.totalBets + 1 })
      .eq('id', user.id);
    if (error) console.warn('incrementWins failed:', error.message);
  },

  incrementLosses: async () => {
    const { user } = get();
    if (!user) return;
    const updated = { ...user, totalLosses: user.totalLosses + 1, totalBets: user.totalBets + 1 };
    set({ user: updated });
    const { error } = await supabase
      .from('profiles')
      .update({ total_bets: user.totalBets + 1 })
      .eq('id', user.id);
    if (error) console.warn('incrementLosses failed:', error.message);
  },

  addCharity: async (amount: number) => {
    const { user } = get();
    if (!user || amount <= 0) return;
    const updated = { ...user, charityContributed: user.charityContributed + amount };
    set({ user: updated });
    const { error } = await supabase
      .from('profiles')
      .update({ charity_donated: updated.charityContributed })
      .eq('id', user.id);
    if (error) console.warn('addCharity failed:', error.message);
  },

  logout: () => {
    set({ user: null });
  },
}));
