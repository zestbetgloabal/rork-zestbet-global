import { coinPackages } from '@/constants/mockData';
import { useUserStore } from '@/store/userStore';

/** Produkt-IDs für App Store / Play Store; dieselben kennt credit_store_purchase auf dem Server */
export const COIN_PRODUCT_IDS: Record<string, string> = Object.fromEntries(
  coinPackages.map((p) => [p.id, `zest_coins_${p.coins}`])
);

export interface CoinStore {
  /** true = es fließt kein Geld */
  simulated: boolean;
  /** true = Coins wurden gutgeschrieben */
  buy: (packageId: string) => Promise<boolean>;
}

/**
 * Aktuell simuliert. Für echte Käufe hier einen RevenueCat-Anbieter einsetzen:
 * Purchases.purchaseStoreProduct(COIN_PRODUCT_IDS[id]) – die Coins schreibt dann der
 * RevenueCat-Webhook serverseitig über credit_store_purchase gut, und buy_coin_package wird gesperrt.
 */
const simulatedStore: CoinStore = {
  simulated: true,
  buy: (packageId) => useUserStore.getState().buyPackage(packageId),
};

export const coinStore: CoinStore = simulatedStore;
