import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { Bet, BetCategory, BetResult, BetStatus, DuelResult, HonorDebt, WalletTransaction } from '@/types';
import { avatarUrl } from '@/store/userStore';
import { isBetExpired, isParticipant, isPast } from '@/utils/helpers';

const BET_SELECT = '*, creator:profiles!bets_creator_id_fkey(id, username, avatar_url), opponent:profiles!bets_opponent_id_fkey(id, username, avatar_url), pool_entries(user_id, tip, created_at, profiles(username, avatar_url)), bet_winners(user_id, payout)';
const DEBT_SELECT = 'id, bet_id, debtor_id, creditor_id, item, redeemed_at, debtor:profiles!honor_debts_debtor_id_fkey(username), creditor:profiles!honor_debts_creditor_id_fkey(username), bet:bets(title, crew_id)';

const TX_LABELS: Record<string, string> = {
  purchase: 'Coins gekauft',
  bet_placed: 'Wette eingesetzt',
  bet_won: 'Wette gewonnen',
  bet_lost: 'Wette verloren',
  refund: 'Erstattung',
  daily_bonus: 'Täglicher Bonus',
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
  stake_type?: string;
  forfeit?: string | null;
  kind?: string;
  pool_options?: string[] | null;
  pool_result?: string | null;
  creator_claim?: string | null;
  opponent_claim?: string | null;
  claimed_at?: string | null;
  disputed_at?: string | null;
  pool_entries?: { user_id: string; tip: string; created_at: string; profiles: { username: string | null; avatar_url: string | null } | null }[];
  bet_winners?: { user_id: string; payout: number }[];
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
    creatorAvatar: avatarUrl(row.creator?.avatar_url),
    opponentId: row.opponent_id,
    opponentName: row.opponent?.username ?? null,
    opponentAvatar: row.opponent ? avatarUrl(row.opponent.avatar_url) : null,
    amount: row.stake,
    category: ((row.category ?? 'custom').toLowerCase() as BetCategory),
    status: row.status as BetStatus,
    result: (row.result as BetResult | null) ?? null,
    winnerId: row.winner_id,
    stakeType: row.stake_type === 'honor' || row.stake_type === 'honor_stake' ? row.stake_type : 'coins',
    forfeit: row.forfeit ?? null,
    kind: row.kind === 'pool' ? 'pool' : 'duel',
    poolOptions: row.pool_options ?? [],
    poolResult: row.pool_result ?? null,
    creatorClaim: (row.creator_claim as DuelResult | null) ?? null,
    opponentClaim: (row.opponent_claim as DuelResult | null) ?? null,
    claimedAt: row.claimed_at ?? null,
    disputedAt: row.disputed_at ?? null,
    entries: [...(row.pool_entries ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => ({
        userId: e.user_id,
        username: e.profiles?.username ?? 'Spieler',
        avatar: avatarUrl(e.profiles?.avatar_url),
        tip: e.tip,
      })),
    winners: (row.bet_winners ?? []).map((w) => ({ userId: w.user_id, payout: w.payout })),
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
    type: (TX_LABELS[row.type] ? row.type : 'purchase') as WalletTransaction['type'],
    amount: row.amount,
    description: row.description ?? TX_LABELS[row.type] ?? 'Transaktion',
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

interface DebtRow {
  id: string;
  bet_id: string;
  debtor_id: string;
  creditor_id: string;
  item: string;
  redeemed_at: string | null;
  debtor: { username: string | null } | null;
  creditor: { username: string | null } | null;
  bet: { title: string; crew_id: string | null } | null;
}

function mapDebt(row: DebtRow): HonorDebt {
  return {
    id: row.id,
    betId: row.bet_id,
    betTitle: row.bet?.title ?? 'Wette',
    crewId: row.bet?.crew_id ?? null,
    debtorId: row.debtor_id,
    debtorName: row.debtor?.username ?? 'Spieler',
    creditorId: row.creditor_id,
    creditorName: row.creditor?.username ?? 'Spieler',
    item: row.item,
    redeemedAt: row.redeemed_at,
  };
}

export type CreateBetInput = Pick<Bet, 'title' | 'description' | 'amount' | 'category' | 'expiresAt' | 'visibility' | 'crewId' | 'stakeType' | 'forfeit' | 'kind' | 'poolOptions'> & {
  tip: string | null;
};

function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String(e.message);
  return 'Bitte versuche es erneut.';
}

/** Server-Aktion ausführen und danach Wetten + Buchungen neu laden */
async function runAction(
  call: () => PromiseLike<{ error: { message: string } | null }>,
  get: () => BetState
): Promise<string | null> {
  try {
    const { error } = await call();
    if (error) throw error;
    return null;
  } catch (e) {
    console.warn('bet action failed:', e);
    return errorMessage(e);
  } finally {
    await get().fetchBets();
    await get().fetchTransactions();
  }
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
  /** Offene Şeref-Schulden (eigene und die der Crews) */
  debts: HonorDebt[];
  createBet: (bet: CreateBetInput) => Promise<{ id: string; inviteCode: string | null } | { error: string }>;
  /** null bei Erfolg, sonst Fehlermeldung */
  acceptBet: (betId: string, inviteCode: string | null) => Promise<string | null>;
  /** Die Aktionen geben null bei Erfolg zurück, sonst die Fehlermeldung */
  reportResult: (betId: string, result: DuelResult) => Promise<string | null>;
  adminDecide: (betId: string, result: DuelResult) => Promise<string | null>;
  joinPool: (betId: string, tip: string) => Promise<string | null>;
  decidePool: (betId: string, option: string) => Promise<string | null>;
  redeemDebt: (debtId: string) => Promise<string | null>;
  cancelBet: (betId: string) => Promise<boolean>;
  getBetsByUser: (userId: string) => Bet[];
  getActiveBets: () => Bet[];
  getPendingBets: () => Bet[];
  reset: () => void;
}

export const useBetStore = create<BetState>()((set, get) => ({
  bets: [],
  transactions: [],
  isLoading: false,
  invitedBet: null,
  debts: [],

  fetchBets: async () => {
    set({ isLoading: true });
    try {
      // Fristen anwenden (48-h-Streit, abgelaufene Wetten); Fehler blockiert das Laden nicht
      const settled = await supabase.rpc('settle_due_bets');
      if (settled.error) console.warn('settle_due_bets failed:', settled.error.message);
      const [betsRes, debtsRes] = await Promise.all([
        supabase.from('bets').select(BET_SELECT).order('created_at', { ascending: false }).limit(100),
        supabase.from('honor_debts').select(DEBT_SELECT).is('redeemed_at', null).order('created_at', { ascending: false }),
      ]);
      if (betsRes.error) throw betsRes.error;
      if (debtsRes.error) throw debtsRes.error;
      // Wetten blockierter Nutzer ausblenden – außer man ist beteiligt oder muss entscheiden
      const blocks = await supabase.from('blocks').select('blocked_id');
      const blocked = new Set((blocks.data ?? []).map((b) => b.blocked_id));
      const userId = (await supabase.auth.getSession()).data.session?.user.id;
      set({
        bets: ((betsRes.data ?? []) as unknown as BetRow[]).map(mapBet).filter((b) =>
          !blocked.has(b.creatorId) || isParticipant(b, userId) || b.status === 'disputed' ||
          (b.kind === 'pool' && b.status === 'active' && isPast(b.expiresAt))),
        debts: ((debtsRes.data ?? []) as unknown as DebtRow[]).map(mapDebt),
        isLoading: false,
      });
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
        .neq('type', 'charity')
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
        p_stake_type: betData.stakeType,
        p_forfeit: betData.forfeit,
        p_kind: betData.kind,
        p_options: betData.kind === 'pool' ? betData.poolOptions : null,
        p_tip: betData.tip,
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

  reportResult: (betId, result) =>
    runAction(() => supabase.rpc('report_result', { p_bet: betId, p_result: result }), get),

  adminDecide: (betId, result) =>
    runAction(() => supabase.rpc('admin_decide', { p_bet: betId, p_result: result }), get),

  joinPool: (betId, tip) => runAction(() => supabase.rpc('join_pool', { p_bet: betId, p_tip: tip }), get),

  decidePool: (betId, option) =>
    runAction(() => supabase.rpc('decide_pool', { p_bet: betId, p_result: option }), get),

  redeemDebt: (debtId) => runAction(() => supabase.rpc('redeem_honor_debt', { p_id: debtId }), get),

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
    return get().bets.filter(b => isParticipant(b, userId));
  },

  getActiveBets: () => {
    return get().bets.filter(b => b.status === 'active' || b.status === 'waiting_result' || b.status === 'disputed');
  },

  getPendingBets: () => {
    return get().bets.filter(b => b.status === 'pending' && !isBetExpired(b));
  },

  reset: () => {
    set({ bets: [], debts: [], transactions: [], isLoading: false, invitedBet: null });
  },
}));
