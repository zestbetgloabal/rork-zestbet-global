import { User, LeaderboardEntry, WalletTransaction, CoinPackage } from '@/types';

export const mockUser: User = {
  id: 'user-1',
  email: 'max@example.com',
  username: 'MaxMuster',
  avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop',
  bio: 'Sportfan & Wettprofi',
  zestCoins: 1250,
  totalWins: 24,
  totalLosses: 12,
  totalBets: 36,
  charityContributed: 180,
  inviteCode: 'ZEST-MAX42',
  friends: ['user-2', 'user-3', 'user-4', 'user-5'],
  createdAt: '2025-01-15T10:00:00Z',
};


export const mockLeaderboard: LeaderboardEntry[] = [
  { id: '1', userId: 'user-4', username: 'GamerKing', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&fit=crop', wins: 42, totalBets: 55, winRate: 76.4, rank: 1, charityContributed: 320 },
  { id: '2', userId: 'user-2', username: 'LisaSport', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&h=200&fit=crop', wins: 38, totalBets: 52, winRate: 73.1, rank: 2, charityContributed: 290 },
  { id: '3', userId: 'user-1', username: 'MaxMuster', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop', wins: 24, totalBets: 36, winRate: 66.7, rank: 3, charityContributed: 180 },
  { id: '4', userId: 'user-3', username: 'TomFit', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop', wins: 20, totalBets: 33, winRate: 60.6, rank: 4, charityContributed: 150 },
  { id: '5', userId: 'user-5', username: 'WeatherPro', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&h=200&fit=crop', wins: 15, totalBets: 28, winRate: 53.6, rank: 5, charityContributed: 100 },
];

export const mockTransactions: WalletTransaction[] = [
  { id: 'tx-1', userId: 'user-1', type: 'purchase', amount: 500, description: '500 Zest-Coins gekauft', createdAt: '2025-02-20T10:00:00Z' },
  { id: 'tx-2', userId: 'user-1', type: 'bet_placed', amount: -50, description: 'Wette: Bayern vs Dortmund', relatedBetId: 'bet-1', createdAt: '2025-02-20T14:00:00Z' },
  { id: 'tx-3', userId: 'user-1', type: 'bet_won', amount: 36, description: 'Gewonnen: Hauptstadt Quiz', relatedBetId: 'bet-4', createdAt: '2025-02-15T20:00:00Z' },
  { id: 'tx-4', userId: 'user-1', type: 'charity', amount: -4, description: 'Charity-Beitrag (10%)', relatedBetId: 'bet-4', createdAt: '2025-02-15T20:00:00Z' },
  { id: 'tx-5', userId: 'user-1', type: 'bonus', amount: 100, description: 'Willkommensbonus', createdAt: '2025-01-15T10:00:00Z' },
];

export const coinPackages: CoinPackage[] = [
  { id: 'pkg-1', name: 'Starter', coins: 100, price: 0.99, bonus: 0 },
  { id: 'pkg-2', name: 'Popular', coins: 500, price: 3.99, bonus: 50, popular: true },
  { id: 'pkg-3', name: 'Pro', coins: 1200, price: 7.99, bonus: 200 },
  { id: 'pkg-4', name: 'Legend', coins: 3000, price: 16.99, bonus: 750 },
];

export const betCategories: { key: string; label: string; icon: string }[] = [
  { key: 'sports', label: 'Sport', icon: '⚽' },
  { key: 'gaming', label: 'Gaming', icon: '🎮' },
  { key: 'fitness', label: 'Fitness', icon: '💪' },
  { key: 'knowledge', label: 'Wissen', icon: '🧠' },
  { key: 'fun', label: 'Spaß', icon: '🎲' },
  { key: 'custom', label: 'Eigene', icon: '✨' },
];
