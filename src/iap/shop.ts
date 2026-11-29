/**
 * The deck store — single decks are ONE-TIME purchases ($4.99 each);
 * the World Pass bundle is a SUBSCRIPTION ($14.99/month or $99.99/year),
 * and the Lifetime Pass is a ONE-TIME purchase ($199.99) with the same
 * access as the World Pass, forever (confirmed prices, 29 Nov 2026).
 *
 * Why the split: he keeps adding packs. A one-time bundle stops paying
 * the moment the paying users are exhausted (Intimate's mistake — no
 * recurring payment). A subscription keeps paying as long as new packs
 * keep shipping, which is the deal with the player: subscribe, and every
 * new pack is included while you're subscribed.
 *
 * ---------------------------------------------------------------------------
 * DEV / SANDBOX MODE — READ THIS BEFORE RELEASE
 * ---------------------------------------------------------------------------
 * `DEV_STORE_MODE` is true: no real Play/App Store products exist yet, so
 * the store runs on a local catalog and purchases are simulated — tapping
 * Buy/Subscribe shows a "TEST MODE — no real money moves" confirm and
 * unlocks on the device. A simulated subscription has no expiry in dev
 * mode; clear it with Settings → Reset demo unlocks.
 *
 * The full react-native-iap flow is wired and runs unchanged in live mode:
 * fetch products (decks + Lifetime Pass as in-app, World Pass as a subscription),
 * request purchase, restore, finish transaction, and an active-subscription
 * check that flips World Pass access off when it lapses. Only the product
 * source and the buy button change between modes. Before release, follow
 * the ordered flip checklist in the README (§2b) — in short: create the
 * products in Play Console (ids in the README table), set
 * DEV_STORE_MODE to false, then clear the app's data (or use Settings →
 * Reset demo unlocks) so test unlocks don't carry into the release build.
 * ---------------------------------------------------------------------------
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import {
  finishTransaction,
  useIAP,
  type Purchase,
} from 'react-native-iap';
import {
  DECKS,
  LIFETIME_PASS,
  STORE_PRODUCT_IDS,
  WORLD_PASS,
  WORLD_PASS_PRODUCT_IDS,
  getDeckByCountry,
  type DeckMeta,
} from '../decks/registry';
import { useSettingsStore } from '../store/useSettingsStore';
import { useShopStore } from '../store/useShopStore';
import { logEvent } from '../analytics/events';

/** Flip to false once the products exist in Play Console. */
export const DEV_STORE_MODE = true;

/** Product ids for the one-time decks (everything except the World Pass). */
const DECK_PRODUCT_IDS: string[] = DECKS.filter((d) => d.productId).map(
  (d) => d.productId as string,
);

/** True for either World Pass product id (monthly or yearly). */
export function isWorldPassProductId(productId: string): boolean {
  return WORLD_PASS_PRODUCT_IDS.includes(productId);
}

/**
 * True for the Lifetime Pass product id. It is a one-time purchase,
 * not a subscription — it must never be treated as one (no subs fetch,
 * no active-subscription check), but it grants the same access.
 */
export function isLifetimePassProductId(productId: string): boolean {
  return productId === LIFETIME_PASS.productId;
}

/**
 * On-device stats for a completed purchase (test or real): a deck
 * unlock logs deck_unlocked, a World Pass subscribe logs
 * world_pass_subscribed. Restores do NOT call this — a restore is not
 * a new purchase.
 */
function logPurchaseEvent(productId: string): void {
  if (isWorldPassProductId(productId)) {
    void logEvent('world_pass_subscribed', {
      billingPeriod:
        productId === WORLD_PASS.yearlyProductId ? 'yearly' : 'monthly',
    });
  } else if (isLifetimePassProductId(productId)) {
    void logEvent('world_pass_subscribed', { billingPeriod: 'lifetime' });
  } else {
    const deck = DECKS.find((d) => d.productId === productId);
    void logEvent('deck_unlocked', { deckId: deck?.id, productId });
  }
}

export type ShopProduct = {
  productId: string;
  title: string;
  subtitle: string;
  priceLabel: string;
  deckId?: string;
  isWorldPass?: boolean;
  /** True for the World Pass: it is a subscription, not a one-time buy. */
  isSubscription?: boolean;
  /** True for the Lifetime Pass: one-time, same access as World Pass. */
  isLifetimePass?: boolean;
  /** Which World Pass billing period this entry is, when it is one. */
  billingPeriod?: 'monthly' | 'yearly' | 'lifetime';
};

/** Local catalog — the source of truth in dev mode, fallback in live mode. */
export function localCatalog(): ShopProduct[] {
  const decks: ShopProduct[] = DECKS.filter((deck) => deck.productId).map(
    (deck) => ({
      productId: deck.productId as string,
      title: deck.title,
      subtitle: deck.subtitle,
      priceLabel: deck.price ?? '',
      deckId: deck.id,
    }),
  );
  return [
    {
      productId: WORLD_PASS.productId,
      title: WORLD_PASS.title,
      subtitle: WORLD_PASS.subtitle,
      priceLabel: WORLD_PASS.price,
      isWorldPass: true,
      isSubscription: true,
      billingPeriod: 'monthly',
    },
    {
      productId: WORLD_PASS.yearlyProductId,
      title: WORLD_PASS.title,
      subtitle: WORLD_PASS.subtitle,
      priceLabel: WORLD_PASS.yearlyPrice,
      isWorldPass: true,
      isSubscription: true,
      billingPeriod: 'yearly',
    },
    {
      productId: LIFETIME_PASS.productId,
      title: LIFETIME_PASS.title,
      subtitle: LIFETIME_PASS.subtitle,
      priceLabel: LIFETIME_PASS.price,
      isLifetimePass: true,
      isSubscription: false,
      billingPeriod: 'lifetime',
    },
    ...decks,
  ];
}

/** The player's free home deck id, from their picked country. */
export function getHomeDeckId(countryId: string | null): string | undefined {
  return getDeckByCountry(countryId)?.id;
}

/**
 * Pure access check, shared by the deck list and the store screen:
 * Everyday is free for everyone, your home deck is free for you, an
 * ACTIVE World Pass subscription opens everything, and owned decks stay
 * owned.
 */
export function isDeckUnlockedFor(
  deck: DeckMeta,
  countryId: string | null,
  ownedProductIds: string[],
  worldPass: boolean,
): boolean {
  if (deck.id === 'everyday') return true;
  if (deck.comingSoon) return false;
  if (deck.countryId && deck.countryId === countryId) return true;
  if (worldPass) return true;
  if (deck.productId && ownedProductIds.includes(deck.productId)) return true;
  return false;
}

export function useShop() {
  const countryId = useSettingsStore((s) => s.countryId);
  const ownedProductIds = useShopStore((s) => s.ownedProductIds);
  const worldPass = useShopStore((s) => s.worldPass);
  const unlockProduct = useShopStore((s) => s.unlockProduct);
  const setWorldPass = useShopStore((s) => s.setWorldPass);

  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const finishedRef = useRef<Set<string>>(new Set());

  const applyPurchase = useCallback(
    (purchase: Purchase) => {
      const productId = purchase.productId;
      if (!STORE_PRODUCT_IDS.includes(productId)) return;
      if (isWorldPassProductId(productId)) {
        setWorldPass(true);
      } else if (isLifetimePassProductId(productId)) {
        // One-time: record it as owned (so it survives the live
        // subscription re-check) AND grant World Pass access forever.
        unlockProduct(productId);
        setWorldPass(true);
      } else {
        unlockProduct(productId);
      }
    },
    [unlockProduct, setWorldPass],
  );

  const iap = useIAP({
    onPurchaseSuccess: (purchase) => {
      applyPurchase(purchase);
      logPurchaseEvent(purchase.productId);
      // Finalize so the store stops replaying the transaction. For
      // subscriptions this is the acknowledgement; for decks it closes
      // the purchase. In dev mode this is a no-op if there is no real
      // transaction.
      void finishTransaction({ purchase, isConsumable: false }).catch(() => {});
      setBusyProductId(null);
    },
    onPurchaseError: (error) => {
      setBusyProductId(null);
      if (!DEV_STORE_MODE) {
        setStoreError(error.message ?? 'Purchase failed. Please try again.');
      }
    },
    onError: (error) => {
      // In dev mode the store may simply not be there — that is expected.
      if (!DEV_STORE_MODE) {
        setStoreError(error.message ?? 'Store unavailable.');
      }
    },
  });

  // Fetch the live catalog once connected (live mode only): decks as
  // one-time products, the World Pass as a subscription.
  useEffect(() => {
    if (DEV_STORE_MODE || !iap.connected) return;
    void iap
      .fetchProducts({
        skus: [...DECK_PRODUCT_IDS, LIFETIME_PASS.productId],
        type: 'in-app',
      })
      .catch(() => {});
    void iap
      .fetchProducts({ skus: WORLD_PASS_PRODUCT_IDS, type: 'subs' })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);

  // Live mode: re-check the subscription on connect. A subscription ends —
  // if the store reports none active, World Pass access flips off.
  useEffect(() => {
    if (DEV_STORE_MODE || !iap.connected) return;
    void iap
      .hasActiveSubscriptions(WORLD_PASS_PRODUCT_IDS)
      .then((active) =>
        // A Lifetime Pass is permanent: never flip access off for it,
        // even when no subscription is active.
        setWorldPass(
          active ||
            useShopStore
              .getState()
              .ownedProductIds.includes(LIFETIME_PASS.productId),
        ),
      )
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);

  // Restore path: any owned purchase the store reports gets unlocked and
  // finished (once — tracked by product id, so replays are harmless).
  useEffect(() => {
    for (const purchase of iap.availablePurchases) {
      const productId = purchase.productId;
      if (!STORE_PRODUCT_IDS.includes(productId)) continue;
      if (finishedRef.current.has(productId)) continue;
      const alreadyOwned =
        isWorldPassProductId(productId)
          ? worldPass
          : ownedProductIds.includes(productId);
      finishedRef.current.add(productId);
      if (!alreadyOwned) {
        applyPurchase(purchase);
        void finishTransaction({ purchase, isConsumable: false }).catch(
          () => {},
        );
      }
    }
  }, [iap.availablePurchases, applyPurchase, ownedProductIds, worldPass]);

  const unlockLocally = useCallback(
    (productId: string) => {
      if (isWorldPassProductId(productId)) setWorldPass(true);
      else if (isLifetimePassProductId(productId)) {
        unlockProduct(productId);
        setWorldPass(true);
      } else unlockProduct(productId);
    },
    [unlockProduct, setWorldPass],
  );

  /** Buy a deck or the Lifetime Pass (one-time), or subscribe to the World Pass. */
  const buy = useCallback(
    async (productId: string): Promise<void> => {
      setStoreError(null);
      const isSubscription = isWorldPassProductId(productId);

      if (DEV_STORE_MODE) {
        const product = localCatalog().find((p) => p.productId === productId);
        return new Promise<void>((resolve) => {
          Alert.alert(
            'TEST MODE — test purchase',
            `No real money moves. This ${isSubscription ? 'subscribes to' : 'unlocks'} "${product?.title ?? productId}" on this device so the flow can be tested.`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve() },
              {
                text: isSubscription ? 'Subscribe (test)' : 'Buy (test)',
                onPress: () => {
                  unlockLocally(productId);
                  logPurchaseEvent(productId);
                  resolve();
                },
              },
            ],
          );
        });
      }

      if (!iap.connected) {
        setStoreError('Store is not connected yet — try again in a moment.');
        return;
      }

      setBusyProductId(productId);
      try {
        if (isSubscription) {
          // Google Play needs the subscription offer token from the
          // fetched subscription product; iOS needs only the SKU.
          const sub = iap.subscriptions.find((s) => s.id === productId);
          const offerToken =
            sub?.subscriptionOffers?.[0]?.offerTokenAndroid ?? undefined;
          if (Platform.OS === 'android' && !offerToken) {
            setBusyProductId(null);
            setStoreError(
              'Subscription offer is still loading — try again in a moment.',
            );
            return;
          }
          await iap.requestPurchase({
            request: {
              apple: { sku: productId },
              google: {
                skus: [productId],
                subscriptionOffers: offerToken
                  ? [{ sku: productId, offerToken }]
                  : undefined,
              },
            },
            type: 'subs',
          });
        } else {
          await iap.requestPurchase({
            request: {
              apple: { sku: productId },
              google: { skus: [productId] },
            },
            type: 'in-app',
          });
        }
        // Result lands in onPurchaseSuccess / onPurchaseError.
      } catch (error) {
        setBusyProductId(null);
        setStoreError(
          error instanceof Error ? error.message : 'Purchase failed.',
        );
      }
    },
    [iap, unlockLocally],
  );

  /** Re-apply purchases the store already knows about (new phone, reinstall). */
  const restore = useCallback(async (): Promise<void> => {
    setStoreError(null);
    if (DEV_STORE_MODE) {
      Alert.alert(
        'TEST MODE — restore',
        'Unlocks live on this device in dev mode, so there is nothing to restore yet. Real restore runs once the Play products exist.',
      );
      return;
    }
    try {
      await iap.restorePurchases();
      await iap.getAvailablePurchases();
      const active = await iap.hasActiveSubscriptions(
        WORLD_PASS_PRODUCT_IDS,
      );
      // getAvailablePurchases returns void — the purchases land in the
      // hook's availablePurchases state. The store check covers a
      // lifetime pass already applied this session; the
      // availablePurchases effect is the final backstop.
      const hasLifetime =
        iap.availablePurchases.some(
          (p) => p.productId === LIFETIME_PASS.productId,
        ) ||
        useShopStore
          .getState()
          .ownedProductIds.includes(LIFETIME_PASS.productId);
      setWorldPass(active || hasLifetime);
    } catch (error) {
      setStoreError(
        error instanceof Error ? error.message : 'Restore failed.',
      );
    }
  }, [iap, setWorldPass]);

  // Catalog: live store prices when we have them, local prices otherwise.
  // Subscriptions come from the subs fetch, decks from the in-app fetch.
  const catalog: ShopProduct[] = localCatalog().map((local) => {
    if (DEV_STORE_MODE) return local;
    const live =
      iap.products.find((p) => p.id === local.productId) ??
      iap.subscriptions.find((p) => p.id === local.productId);
    return live ? { ...local, priceLabel: live.displayPrice } : local;
  });

  const isDeckUnlocked = useCallback(
    (deck: DeckMeta) =>
      isDeckUnlockedFor(deck, countryId, ownedProductIds, worldPass),
    [countryId, ownedProductIds, worldPass],
  );

  return {
    mode: DEV_STORE_MODE ? ('dev' as const) : ('live' as const),
    connected: iap.connected,
    storeError,
    catalog,
    busyProductId,
    ownedProductIds,
    worldPass,
    lifetimePass: ownedProductIds.includes(LIFETIME_PASS.productId),
    homeDeckId: getHomeDeckId(countryId),
    isDeckUnlocked,
    buy,
    restore,
  };
}
