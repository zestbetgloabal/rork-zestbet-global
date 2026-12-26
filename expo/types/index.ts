export interface User {
  id: string;
  email: string;
  username: string;
  avatar: string;
  bio: string;
  zestCoins: number;
  totalWins: number;
  totalLosses: number;
  totalBets: number;
  honorWins: number;
  createdAt: string;
}

export interface Bet {
  id: string;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar: string;
  opponentId: string | null;
  opponentName: string | null;
  opponentAvatar: string | null;
  amount: number;
  category: BetCategory;
  status: BetStatus;
  result: BetResult | null;
  winnerId: string | null;
  stakeType: StakeType;
  forfeit: string | null;
  kind: BetKind;
  poolOptions: string[];
  poolResult: string | null;
  creatorClaim: DuelResult | null;
  opponentClaim: DuelResult | null;
  claimedAt: string | null;
  disputedAt: string | null;
  entries: PoolEntry[];
  winners: { userId: string; payout: number }[];
  createdAt: string;
  expiresAt: string;
  visibility: BetVisibility;
  inviteCode: string | null;
  crewId: string | null;
}

export type StakeType = 'coins' | 'honor' | 'honor_stake';
export type BetKind = 'duel' | 'pool';
export type DuelResult = 'creator_won' | 'opponent_won';

export interface PoolEntry {
  userId: string;
  username: string;
  avatar: string;
  tip: string;
}

export interface HonorDebt {
  id: string;
  betId: string;
  betTitle: string;
  crewId: string | null;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  item: string;
  redeemedAt: string | null;
}

export interface CrewRankingEntry {
  userId: string;
  username: string;
  avatar: string;
  wins: number;
  honorWins: number;
  netCoins: number;
}

export type BetVisibility = 'public' | 'private' | 'crew';

export interface CrewMember {
  id: string;
  username: string;
  avatar: string;
}

export interface Crew {
  id: string;
  name: string;
  inviteCode: string;
  creatorId: string | null;
  members: CrewMember[];
}

export type BetCategory =
  | 'sports'
  | 'gaming'
  | 'fitness'
  | 'knowledge'
  | 'fun'
  | 'custom';

export type BetStatus =
  | 'pending'
  | 'active'
  | 'waiting_result'
  | 'disputed'
  | 'completed'
  | 'expired'
  | 'cancelled';

export type BetResult = 'creator_won' | 'opponent_won' | 'draw';

export interface WalletTransaction {
  id: string;
  userId: string;
  type: 'purchase' | 'bet_placed' | 'bet_won' | 'bet_lost' | 'refund' | 'daily_bonus';
  amount: number;
  description: string;
  relatedBetId?: string;
  createdAt: string;
}

export interface CoinPackage {
  id: string;
  name: string;
  coins: number;
  price: number;
  popular?: boolean;
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  username: string;
  avatar: string;
  wins: number;
  totalBets: number;
  winRate: number;
  rank: number;
  honorWins: number;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'bet_invite' | 'bet_accepted' | 'bet_result' | 'coins_received';
  title: string;
  message: string;
  read: boolean;
  relatedBetId?: string;
  createdAt: string;
}
