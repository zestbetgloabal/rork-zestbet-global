import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { Bet, BetCategory, BetResult, BetStatus, WalletTransaction } from '@/types';
import { DEFAULT_AVATAR } from '@/store/userStore';
import { isBetExpired } from '@/utils/helpers';

const BET_SELECT = '*, creator:profiles!bets_creator_id_fkey(id, username, avatar_url), opponent:profiles!bets_opponent_id_fkey(id, username, avatar_url)';

const TX_LABELS: Record<string, string> = {
  purchase: 'Coins gekauft',
  bet_placed: 'Wette eingesetzt',
  bet_won: 'Wette gewonnen',
  bet_lost: 'Wette verloren',
  charity: 'Charity-Beitrag',
  bonus: 'Bonus',
  refund: 'Erstattung',
};

interface ProfileStub {
  id: string;
  username: string | null;
  avatar_url: string | null;
}

interface BetRow {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  stake: number;
  creator_id: string;
  opponent_id: string | null;
  winner_id: string | null;
  status: string;
  result: string | null;
  creator_confirmed: boolean;
  opponent_confirmed: boolean;
  charity_amount: number;
  created_at: string | null;
  expires_at: string | null;
  visibility: string;
  invite_code: string | null;
  crew_id: string | null;
  creator: ProfileStub | null;
  opponent: ProfileStub | null;
}

function mapBet(row: BetRow): Bet {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    creatorId: row.creator_id,
    creatorName: row.creator?.username ?? 'Spieler',
    creatorAvatar: row.creator?.avatar_url ?? DEFAULT_AVATAR,
    opponentId: row.opponent_id,
    opponentName: row.opponent?.username ?? null,
    opponentAvatar: row.opponent?.avatar_url ?? null,
    amount: row.stake,
    category: ((row.category ?? 'custom').toLowerCase() as BetCategory),
    status: row.status as BetStatus,
    result: (row.result as BetResult | null) ?? null,
    creatorConfirmed: row.creator_confirmed,
    opponentConfirmed: row.opponent_confirmed,
    winnerId: row.winner_id,
    charityAmount: row.charity_amount ?? 0,
    visibility: row.visibility === 'public' || row.visibility === 'crew' ? row.visibility : 'private',
    crewId: row.crew_id ?? null,
    inviteCode: row.invite_code,
    createdAt: row.created_at ?? new Date().toISOString(),
    expiresAt: row.expires_at ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

interface TransactionRow {
  id: string;
  user_id: string;
  amount: number;
  type: string;
  description: string | null;
  created_at: string | null;
}

function mapTransaction(row: TransactionRow): WalletTransaction {
  return {
    id: row.id,
    userId: row.user_id,
    type: (TX_LABELS[row.type] ? row.type : 'bonus') as WalletTransaction['type'],
    amount: row.amount,
    description: row.description ?? TX_LABELS[row.type] ?? 'Transaktion',
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export interface SettleResult {
  winnerId: string;
  winAmount: number;
  charityAmount: number;
}

function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String(e.message);
  return 'Bitte versuche es erneut.';
}

interface BetState {
  bets: Bet[];
  transactions: WalletTransaction[];
  isLoading: boolean;
  /** Per Code geöffnete private Wette – bewusst getrennt vom Feed */
  invitedBet: Bet | null;
  findByCode: (code: string) => Promise<{ betId: string } | { error: string }>;
  fetchBets: () => Promise<void>;
  fetchTransactions: () => Promise<void>;
  createBet: (bet: Pick<Bet, 'title' | 'description' | 'amount' | 'category' | 'expiresAt' | 'visibility' | 'crewId'>) => Promise<{ id: string; inviteCode: string | null } | { error: string }>;
  /** null bei Erfolg, sonst Fehlermeldung */
  acceptBet: (betId: string, inviteCode: string | null) => Promise<string | null>;
  submitResult: (betId: string, userId: string, result: 'creator_won' | 'opponent_won') => Promise<void>;
  confirmResult: (betId: string, userId: string) => Promise<SettleResult | null>;
  cancelBet: (betId: string) => Promise<boolean>;
  getBetsByUser: (userId: string) => Bet[];
  getActiveBets: () => Bet[];
  getPendingBets: () => Bet[];
  addTransaction: (tx: Omit<WalletTransaction, 'id' | 'createdAt'>) => Promise<void>;
  reset: () => void;
}

export const useBetStore = create<BetState>()((set, get) => ({
  bets: [],
  transactions: [],
  isLoading: false,
  invitedBet: null,

  fetchBets: async () => {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from('bets')
        .select(BET_SELECT)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      set({ bets: (data ?? []).map(mapBet), isLoading: false });
    } catch (e) {
      console.warn('fetchBets failed:', e);
      set({ isLoading: false });
    }
  },

  fetchTransactions: async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      set({ transactions: (data ?? []).map(mapTransaction) });
    } catch (e) {
      console.warn('fetchTransactions failed:', e);
    }
  },

  createBet: async (betData) => {
    try {
      // Server prüft Coins, zieht den Einsatz ab und erzeugt den Code
      const { data, error } = await supabase.rpc('create_zest_bet', {
        p_title: betData.title,
        p_description: betData.description,
        p_category: betData.category,
        p_stake: betData.amount,
        p_expires_at: betData.expiresAt,
        p_visibility: betData.visibility,
        p_crew_id: betData.crewId,
      });
      if (error) throw error;
      const created = data as { id: string; invite_code: string | null };
      await get().fetchBets();
      await get().fetchTransactions();
      return { id: created.id, inviteCode: created.invite_code };
    } catch (e) {
      console.warn('createBet failed:', e);
      return { error: errorMessage(e) };
    }
  },

  findByCode: async (input) => {
    const raw = input.trim().toUpperCase().replace(/\s/g, '');
    const code = raw.startsWith('ZEST-') ? raw : `ZEST-${raw.replace(/^ZEST/, '')}`;
    try {
      const { data, error } = await supabase.rpc('get_bet_by_code', { p_code: code });
      if (error) throw error;
      const bet = mapBet(data as BetRow);
      set({ invitedBet: bet });
      return { betId: bet.id };
    } catch (e) {
      console.warn('findByCode failed:', e);
      return { error: errorMessage(e) };
    }
  },

  acceptBet: async (betId, inviteCode) => {
    try {
      // Server zieht den Einsatz ab und schreibt die Transaktion (-stake)
      const { error } = await supabase.rpc('join_zest_bet', { bet_id: betId, p_code: inviteCode });
      if (error) throw error;

      await get().fetchBets();
      await get().fetchTransactions();
      return null;
    } catch (e) {
      console.warn('acceptBet failed:', e);
      return errorMessage(e);
    }
  },

  submitResult: async (betId, _userId, result) => {
    try {
      const { error } = await supabase.rpc('submit_zest_result', { bet_id: betId, p_result: result });
      if (error) throw error;
      await get().fetchBets();
    } catch (e) {
      console.warn('submitResult failed:', e);
    }
  },

  confirmResult: async (betId) => {
    try {
      const { data, error } = await supabase.rpc('confirm_zest_result', { bet_id: betId });
      if (error) throw error;
      await get().fetchBets();
      if (data && typeof data === 'object' && 'winner_id' in data) {
        return {
          winnerId: String(data.winner_id),
          winAmount: Number(data.win_amount),
          charityAmount: Number(data.charity_amount),
        };
      }
      return null;
    } catch (e) {
      console.warn('confirmResult failed:', e);
      return null;
    }
  },

  cancelBet: async (betId) => {
    try {
      // Storno und Rückerstattung passieren zusammen auf dem Server
      const { error } = await supabase.rpc('cancel_zest_bet', { bet_id: betId });
      if (error) throw error;
      await get().fetchBets();
      await get().fetchTransactions();
      return true;
    } catch (e) {
      console.warn('cancelBet failed:', e);
      return false;
    }
  },

  getBetsByUser: (userId) => {
    return get().bets.filter(b => b.creatorId === userId || b.opponentId === userId);
  },

  getActiveBets: () => {
    return get().bets.filter(b => b.status === 'active' || b.status === 'waiting_result');
  },

  getPendingBets: () => {
    return get().bets.filter(b => b.status === 'pending' && !isBetExpired(b));
  },

  addTransaction: async (tx) => {
    const local: WalletTransaction = {
      ...tx,
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    set((state) => ({ transactions: [local, ...state.transactions] }));

    try {
      await supabase.from('transactions').insert({
        user_id: tx.userId,
        amount: tx.amount,
        type: tx.type,
        description: tx.description,
      });
    } catch (e) {
      console.warn('addTransaction failed:', e);
    }
  },

  reset: () => {
    set({ bets: [], transactions: [], isLoading: false, invitedBet: null });
  },
}));
