import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type ShopState = {
  /** Product ids the player owns (single decks), e.g. 'actup_deck_ghana'. */
  ownedProductIds: string[];
  /**
   * True while the World Pass subscription is ACTIVE. Subscriptions end:
   * this flips false when the store reports no active subscription
   * (cancelled, expired, or lapsed). In dev mode it is set by the
   * simulated subscribe and cleared by "Reset demo unlocks".
   */
  worldPass: boolean;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  unlockProduct: (productId: string) => void;
  setWorldPass: (owned: boolean) => void;
  /** Dev-only: wipe demo unlocks so a purchase flow can be tested again. */
  resetForTesting: () => void;
};

/**
 * What the player owns, persisted on the device. Single decks are
 * one-time purchases: bought once, they stay bought. The World Pass is a
 * subscription: `worldPass` is only true while it is active, and live
 * mode re-checks it with the store (see src/iap/shop.ts).
 */
export const useShopStore = create<ShopState>()(
  persist(
    (set) => ({
      ownedProductIds: [],
      worldPass: false,
      hydrated: false,
      unlockProduct: (productId) =>
        set((state) =>
          state.ownedProductIds.includes(productId)
            ? state
            : { ownedProductIds: [...state.ownedProductIds, productId] },
        ),
      setWorldPass: (owned) => set({ worldPass: owned }),
      resetForTesting: () => set({ ownedProductIds: [], worldPass: false }),
    }),
    {
      name: 'actup:shop:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        ownedProductIds: state.ownedProductIds,
        worldPass: state.worldPass,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useShopStore.setState({ hydrated: true });
        }
      },
    },
  ),
);
