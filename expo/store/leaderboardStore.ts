import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { LeaderboardEntry } from '@/types';
import { DEFAULT_AVATAR } from '@/store/userStore';


interface LeaderboardState {
  entries: LeaderboardEntry[];
  isLoading: boolean;
  fetchLeaderboard: () => Promise<void>;
}

export const useLeaderboardStore = create<LeaderboardState>((set) => ({
  entries: [],
  isLoading: false,

  fetchLeaderboard: async () => {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, avatar_url, coins, wins, total_bets, charity_donated')
        .order('wins', { ascending: false })
        .order('coins', { ascending: false })
        .limit(50);
      if (error) throw error;

      const entries: LeaderboardEntry[] = (data ?? []).map((row, index) => ({
        id: `lb-${row.id}`,
        userId: row.id,
        username: row.username ?? 'Spieler',
        avatar: row.avatar_url ?? DEFAULT_AVATAR,
        wins: row.wins ?? 0,
        totalBets: row.total_bets ?? 0,
        winRate: (row.total_bets ?? 0) > 0 ? ((row.wins ?? 0) / (row.total_bets ?? 1)) * 100 : 0,
        rank: index + 1,
        charityContributed: row.charity_donated ?? 0,
      }));

      set({ entries, isLoading: false });
    } catch (e) {
      console.warn('fetchLeaderboard failed:', e);
      set({ isLoading: false });
    }
  },
}));
