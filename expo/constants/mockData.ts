import { CoinPackage } from '@/types';

export const coinPackages: CoinPackage[] = [
  { id: 'pkg-1', name: 'Starter', coins: 100, price: 0.99 },
  { id: 'pkg-2', name: 'Popular', coins: 550, price: 3.99, popular: true },
  { id: 'pkg-3', name: 'Pro', coins: 1400, price: 7.99 },
  { id: 'pkg-4', name: 'Legend', coins: 3750, price: 16.99 },
];

export const betCategories: { key: string; label: string; icon: string }[] = [
  { key: 'sports', label: 'Sport', icon: '⚽' },
  { key: 'gaming', label: 'Gaming', icon: '🎮' },
  { key: 'fitness', label: 'Fitness', icon: '💪' },
  { key: 'knowledge', label: 'Wissen', icon: '🧠' },
  { key: 'fun', label: 'Spaß', icon: '🎲' },
  { key: 'custom', label: 'Eigene', icon: '✨' },
];
