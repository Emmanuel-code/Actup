import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { DECKS, type DeckMeta } from '../decks/registry';
import { DEV_STORE_MODE, useShop, type ShopProduct } from '../iap/shop';
import {
  buildDeckShareText,
  decodeImportCode,
  marketplacePriceLabel,
  type MarketplaceDeck,
} from '../game/marketplace';
import { languageLabel } from '../game/languages';
import { isTeamPack, teamPackLabel } from '../game/teamPacks';
import {
  creatorDeckStatus,
  creatorLabel,
  limitedLabel,
} from '../game/creatorDecks';
import {
  SEED_MARKETPLACE_DECKS,
  ledgerTotals,
  newMarketplaceDeckId,
  useCreatorStore,
} from '../store/useCreatorStore';
import { allCountries } from '../regions';
import { logEvent } from '../analytics/events';
import { COLORS } from '../theme';

/**
 * The deck store. Single decks are one-time purchases; the World Pass is
 * a subscription (monthly or yearly) that opens every deck now plus every
 * new pack as it ships — and the Lifetime Pass is the same access, bought
 * once, yours forever.
 */
export default function StoreScreen() {
  const router = useRouter();
  const shop = useShop();

  // On-device stats only — counts store visits, nothing about the player.
  useEffect(() => {
    void logEvent('store_opened');
  }, []);

  const worldPassProducts = shop.catalog.filter((p) => p.isWorldPass);
  const [passPeriod, setPassPeriod] = useState<'monthly' | 'yearly'>(
    'monthly',
  );
  const worldPassProduct =
    worldPassProducts.find((p) => p.billingPeriod === passPeriod) ??
    worldPassProducts[0];
  const lifetimeProduct = shop.catalog.find((p) => p.isLifetimePass);

  const { yours, unlockable, comingSoon, teamPacks } = useMemo(() => {
    const yours: DeckMeta[] = [];
    const unlockable: DeckMeta[] = [];
    const teamPacks: DeckMeta[] = [];
    const comingSoon: { id: string; title: string; subtitle: string }[] = [];

    for (const deck of DECKS) {
      if (deck.comingSoon) {
        comingSoon.push({
          id: deck.id,
          title: `${deck.title} Edition`,
          subtitle: deck.subtitle,
        });
      } else if (isTeamPack(deck)) {
        // Team packs get their own section below — they are not
        // listed twice (once here, once there).
        teamPacks.push(deck);
      } else if (shop.isDeckUnlocked(deck)) {
        yours.push(deck);
      } else {
        unlockable.push(deck);
      }
    }

    // Country editions that don't exist yet — one per picked country.
    for (const country of allCountries()) {
      if (!country.deckId) {
        comingSoon.push({
          id: `country-${country.id}`,
          title: `${country.name} Edition`,
          subtitle: 'Local words, local laughs — on the way.',
        });
      }
    }

    return { yours, unlockable, comingSoon, teamPacks };
  }, [shop]);

  const priceFor = (deck: DeckMeta): string => {
    const product: ShopProduct | undefined = shop.catalog.find(
      (p) => p.deckId === deck.id,
    );
    return product?.priceLabel ?? deck.price ?? '';
  };

  const buyDeck = (deck: DeckMeta) => {
    if (!deck.productId) return;
    void shop.buy(deck.productId);
  };

  // --- Community marketplace (Phase 6, on-device only) ---
  const published = useCreatorStore((s) => s.published);
  const imported = useCreatorStore((s) => s.imported);
  const ownedMarketplaceIds = useCreatorStore((s) => s.ownedIds);
  const ledger = useCreatorStore((s) => s.ledger);
  const markMarketplaceOwned = useCreatorStore((s) => s.markOwned);
  const recordTestSale = useCreatorStore((s) => s.recordTestSale);
  const importMarketplaceDeck = useCreatorStore((s) => s.importDeck);
  const removePublished = useCreatorStore((s) => s.removePublished);
  const removeImported = useCreatorStore((s) => s.removeImported);
  const totals = ledgerTotals(ledger);

  const [showImport, setShowImport] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importedOk, setImportedOk] = useState<string | null>(null);

  const isMarketplaceOwned = (deck: MarketplaceDeck) =>
    deck.priceUsd <= 0 || ownedMarketplaceIds.includes(deck.id);

  const playMarketplaceDeck = (deck: MarketplaceDeck) => {
    router.push({ pathname: '/game', params: { deckId: deck.id } });
  };

  const shareMarketplaceDeck = async (deck: MarketplaceDeck) => {
    try {
      await Share.share({ message: buildDeckShareText(deck) });
      void logEvent('marketplace_deck_shared', { deckId: deck.id });
    } catch {
      // Share sheet dismissed — nothing to do.
    }
  };

  /** Buy a community deck: simulated purchase, TEST MODE, no real money. */
  const buyMarketplaceDeck = (deck: MarketplaceDeck) => {
    Alert.alert(
      'TEST MODE — test purchase',
      `No real money moves. This unlocks "${deck.title}" (${marketplacePriceLabel(deck.priceUsd)}) on this device so the flow can be tested.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Buy (test)',
          onPress: () => {
            markMarketplaceOwned(deck.id);
            void logEvent('marketplace_deck_purchased', {
              deckId: deck.id,
            });
          },
        },
      ],
    );
  };

  const doImport = () => {
    setImportError(null);
    setImportedOk(null);
    try {
      const payload = decodeImportCode(importCode);
      const deck: MarketplaceDeck = {
        id: newMarketplaceDeckId(),
        title: payload.title,
        subtitle: `Imported · ${payload.words.length} words`,
        words: payload.words,
        language: payload.language,
        priceUsd: 0,
        creator: 'Imported',
        source: 'imported',
        createdAt: Date.now(),
      };
      importMarketplaceDeck(deck);
      void logEvent('marketplace_deck_imported', { deckId: deck.id });
      setImportCode('');
      setImportedOk(`Imported "${deck.title}" — ready to play.`);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'That code could not be read.',
      );
    }
  };

  const confirmRemovePublished = (deck: MarketplaceDeck) => {
    Alert.alert(
      `Remove "${deck.title}"?`,
      'This takes it out of the marketplace on this phone. Anyone who already imported it keeps their copy.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removePublished(deck.id),
        },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Deck Store</Text>
      <Text style={styles.subtitle}>
        Single decks are one-time purchases — buy once, yours forever. World
        Pass is a subscription: every deck now, plus every new pack as it
        ships.
      </Text>

      {DEV_STORE_MODE && (
        <View style={styles.devBanner}>
          <Text style={styles.devBannerText}>
            TEST MODE — buys are simulated, no real money moves. Flip
            DEV_STORE_MODE in src/iap/shop.ts once the Play products exist.
          </Text>
        </View>
      )}

      {!DEV_STORE_MODE && !shop.connected && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            Store is not connected yet — prices may be out of date. Check
            your connection and come back.
          </Text>
        </View>
      )}

      {shop.storeError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{shop.storeError}</Text>
        </View>
      )}

      {worldPassProduct && (
        <View style={[styles.card, styles.worldPassCard]}>
          <Text style={styles.worldPassKicker}>
            SUBSCRIPTION · BEST VALUE
          </Text>
          <Text style={styles.cardTitle}>{worldPassProduct.title}</Text>
          <Text style={styles.cardSubtitle}>{worldPassProduct.subtitle}</Text>
          <Text style={styles.worldPassNote}>
            Every new pack is included while you are subscribed — that is
            the deal: we keep shipping decks, you keep playing them.
          </Text>
          {shop.worldPass ? (
            shop.lifetimePass ? (
              <>
                <View style={styles.ownedBadge}>
                  <Text style={styles.ownedBadgeText}>
                    LIFETIME PASS ✓
                  </Text>
                </View>
                <Text style={styles.manageNote}>
                  Yours forever — no renewal, nothing to cancel.
                </Text>
              </>
            ) : (
              <>
                <View style={styles.ownedBadge}>
                  <Text style={styles.ownedBadgeText}>SUBSCRIBED ✓</Text>
                </View>
                <Text style={styles.manageNote}>
                  Manage or cancel anytime in the Play Store.
                </Text>
              </>
            )
          ) : (
            <>
              <View style={styles.periodRow}>
                <Pressable
                  style={[
                    styles.periodButton,
                    passPeriod === 'monthly' && styles.periodButtonActive,
                  ]}
                  onPress={() => setPassPeriod('monthly')}
                >
                  <Text
                    style={[
                      styles.periodButtonText,
                      passPeriod === 'monthly' &&
                        styles.periodButtonTextActive,
                    ]}
                  >
                    Monthly
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.periodButton,
                    passPeriod === 'yearly' && styles.periodButtonActive,
                  ]}
                  onPress={() => setPassPeriod('yearly')}
                >
                  <Text
                    style={[
                      styles.periodButtonText,
                      passPeriod === 'yearly' &&
                        styles.periodButtonTextActive,
                    ]}
                  >
                    Yearly · Save 44%
                  </Text>
                </Pressable>
              </View>
              <Pressable
                style={styles.buyButton}
                disabled={shop.busyProductId === worldPassProduct.productId}
                onPress={() => void shop.buy(worldPassProduct.productId)}
              >
                {shop.busyProductId === worldPassProduct.productId ? (
                  <ActivityIndicator color={COLORS.background} />
                ) : (
                  <Text style={styles.buyButtonText}>
                    Subscribe · {worldPassProduct.priceLabel}
                  </Text>
                )}
              </Pressable>
              {lifetimeProduct && (
                <>
                  <Pressable
                    style={styles.lifetimeButton}
                    disabled={
                      shop.busyProductId === lifetimeProduct.productId
                    }
                    onPress={() => void shop.buy(lifetimeProduct.productId)}
                  >
                    {shop.busyProductId === lifetimeProduct.productId ? (
                      <ActivityIndicator color={COLORS.yellow} />
                    ) : (
                      <Text style={styles.lifetimeButtonText}>
                        Lifetime Pass · {lifetimeProduct.priceLabel} once
                      </Text>
                    )}
                  </Pressable>
                  <Text style={styles.lifetimeNote}>
                    Pay once, yours forever — same access as World Pass,
                    no renewal.
                  </Text>
                </>
              )}
            </>
          )}
        </View>
      )}

      <Text style={styles.sectionLabel}>YOURS</Text>
      {yours.map((deck) => (
        <View key={deck.id} style={styles.card}>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{deck.title}</Text>
            <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
            <Text style={styles.cardMeta}>
              {deck.id === shop.homeDeckId
                ? 'Your home deck · Free'
                : `${deck.words.length} words · Free`}
              {deck.language && deck.language !== 'en'
                ? ` · ${languageLabel(deck.language)}`
                : ''}
              {deck.creator ? ` · ${creatorLabel(deck.creator)}` : ''}
              {deck.limitedUntil
                ? creatorDeckStatus(deck, true) === 'expired-owned'
                  ? ' · Limited time ended · yours to keep'
                  : ` · ${limitedLabel(deck.limitedUntil)}`
                : ''}
            </Text>
          </View>
          <Pressable
            style={styles.playButton}
            onPress={() =>
              router.push({ pathname: '/game', params: { deckId: deck.id } })
            }
          >
            <Text style={styles.playButtonText}>PLAY</Text>
          </Pressable>
        </View>
      ))}

      {unlockable.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>UNLOCK MORE</Text>
          {unlockable.map((deck) => (
            <View key={deck.id} style={styles.card}>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{deck.title}</Text>
                <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
                <Text style={styles.cardMeta}>
                  {creatorDeckStatus(deck, false) === 'expired'
                    ? 'Limited time ended'
                    : `${deck.words.length} words`}
                  {deck.language && deck.language !== 'en'
                    ? ` · ${languageLabel(deck.language)}`
                    : ''}
                  {deck.creator ? ` · ${creatorLabel(deck.creator)}` : ''}
                  {deck.limitedUntil &&
                  creatorDeckStatus(deck, false) !== 'expired'
                    ? ` · ${limitedLabel(deck.limitedUntil)}`
                    : ''}
                </Text>
              </View>
              {creatorDeckStatus(deck, false) === 'expired' ? (
                <View style={styles.soonBadge}>
                  <Text style={styles.soonBadgeText}>ENDED</Text>
                </View>
              ) : (
                <Pressable
                  style={styles.buyButtonSmall}
                  disabled={shop.busyProductId === deck.productId}
                  onPress={() => buyDeck(deck)}
                >
                  {shop.busyProductId === deck.productId ? (
                    <ActivityIndicator color={COLORS.background} />
                  ) : (
                    <Text style={styles.buyButtonText}>
                      {priceFor(deck)}
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          ))}
        </>
      )}

      {/* B2B team-building packs (Phase 8) — one section inside the
          Store, no new top-level navigation. Event-friendly, clean
          word lists for schools, churches and companies. The honest
          line: bulk / org licensing, invoicing and org accounts are a
          later step — for now a pack is bought like any deck
          (simulated while the store is in TEST MODE). */}
      {teamPacks.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>TEAM PACKS</Text>
          <View style={[styles.card, styles.marketplaceCard]}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>For groups & events</Text>
              <Text style={styles.cardSubtitle}>
                Clean, event-friendly word lists for schools, churches
                and companies — made for a hall full of people, not just
                a living room. Bulk or org licensing, invoicing and org
                accounts are a later step: for now a pack is bought like
                any deck, and World Pass covers them like any deck.
              </Text>
            </View>
          </View>
          {teamPacks.map((deck) => (
            <View key={deck.id} style={styles.card}>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{deck.title}</Text>
                <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
                <Text style={styles.cardMeta}>
                  {deck.words.length} words · {teamPackLabel(deck)}
                </Text>
              </View>
              {shop.isDeckUnlocked(deck) ? (
                <Pressable
                  style={styles.playButton}
                  onPress={() =>
                    router.push({
                      pathname: '/game',
                      params: { deckId: deck.id },
                    })
                  }
                >
                  <Text style={styles.playButtonText}>PLAY</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.buyButtonSmall}
                  disabled={shop.busyProductId === deck.productId}
                  onPress={() => buyDeck(deck)}
                >
                  {shop.busyProductId === deck.productId ? (
                    <ActivityIndicator color={COLORS.background} />
                  ) : (
                    <Text style={styles.buyButtonText}>
                      {priceFor(deck)}
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          ))}
        </>
      )}

      {comingSoon.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>COMING SOON</Text>
          {comingSoon.map((deck) => (
            <View key={deck.id} style={[styles.card, styles.cardComingSoon]}>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{deck.title}</Text>
                <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
              </View>
              <View style={styles.soonBadge}>
                <Text style={styles.soonBadgeText}>SOON</Text>
              </View>
            </View>
          ))}
        </>
      )}

      {/* Community marketplace — one section inside the Store, no new
          top-level navigation. On-device only: no server, no real money.
          The how-it-works note states the 70/30 split as the plan and
          names the payout gap honestly. */}
      <Text style={styles.sectionLabel}>COMMUNITY MARKETPLACE</Text>
      <View style={[styles.card, styles.marketplaceCard]}>
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>Made by players</Text>
          <Text style={styles.cardSubtitle}>
            Free to publish. A paid deck costs $0.99, $1.99 or $4.99 once —
            the creator keeps 70%, Act Up keeps 30% (the planned split).
            Sales here are simulated test sales for now: real payouts need
            a payout provider (e.g. Paystack / Stripe Connect) and a
            backend to hold real listings — that step is still ahead, so no
            real money moves yet.
          </Text>
          <Text style={styles.cardMeta}>
            Your simulated earnings: {totals.sales}{' '}
            {totals.sales === 1 ? 'sale' : 'sales'} · $
            {(totals.creatorCents / 100).toFixed(2)} (test)
          </Text>
        </View>
      </View>

      {SEED_MARKETPLACE_DECKS.map((deck) => (
        <View key={deck.id} style={styles.card}>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{deck.title}</Text>
            <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
            <Text style={styles.cardMeta}>
              {deck.words.length} words · {deck.creator}
              {deck.language !== 'en'
                ? ` · ${languageLabel(deck.language)}`
                : ''}
            </Text>
          </View>
          {isMarketplaceOwned(deck) ? (
            <Pressable
              style={styles.playButton}
              onPress={() => playMarketplaceDeck(deck)}
            >
              <Text style={styles.playButtonText}>PLAY</Text>
            </Pressable>
          ) : (
            <Pressable
              style={styles.buyButtonSmall}
              onPress={() => buyMarketplaceDeck(deck)}
            >
              <Text style={styles.buyButtonText}>
                {marketplacePriceLabel(deck.priceUsd)}
              </Text>
            </Pressable>
          )}
        </View>
      ))}

      {published.map((deck) => {
        const line = ledger[deck.id];
        return (
          <View key={deck.id} style={styles.card}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{deck.title} · Yours</Text>
              <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
              <Text style={styles.cardMeta}>
                {deck.words.length} words ·{' '}
                {marketplacePriceLabel(deck.priceUsd)}
                {deck.language !== 'en'
                  ? ` · ${languageLabel(deck.language)}`
                  : ''}
                {line
                  ? ` · ${line.sales} test ${line.sales === 1 ? 'sale' : 'sales'} · $${(line.creatorCents / 100).toFixed(2)} earned (test)`
                  : ''}
              </Text>
              <View style={styles.miniRow}>
                <Pressable onPress={() => void shareMarketplaceDeck(deck)}>
                  <Text style={styles.miniLink}>Share</Text>
                </Pressable>
                {deck.priceUsd > 0 && (
                  <Pressable
                    onPress={() => {
                      recordTestSale(deck.id);
                      void logEvent('marketplace_sale_simulated', {
                        deckId: deck.id,
                      });
                    }}
                  >
                    <Text style={styles.miniLink}>
                      Simulate a sale (test)
                    </Text>
                  </Pressable>
                )}
                <Pressable onPress={() => confirmRemovePublished(deck)}>
                  <Text style={styles.miniLinkDanger}>Remove</Text>
                </Pressable>
              </View>
            </View>
            <Pressable
              style={styles.playButton}
              onPress={() => playMarketplaceDeck(deck)}
            >
              <Text style={styles.playButtonText}>PLAY</Text>
            </Pressable>
          </View>
        );
      })}

      {imported.map((deck) => (
        <View key={deck.id} style={styles.card}>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>{deck.title} · Imported</Text>
            <Text style={styles.cardSubtitle}>{deck.subtitle}</Text>
            <Text style={styles.cardMeta}>
              {deck.words.length} words
              {deck.language !== 'en'
                ? ` · ${languageLabel(deck.language)}`
                : ''}
            </Text>
            <View style={styles.miniRow}>
              <Pressable onPress={() => void shareMarketplaceDeck(deck)}>
                <Text style={styles.miniLink}>Share</Text>
              </Pressable>
              <Pressable onPress={() => removeImported(deck.id)}>
                <Text style={styles.miniLinkDanger}>Remove</Text>
              </Pressable>
            </View>
          </View>
          <Pressable
            style={styles.playButton}
            onPress={() => playMarketplaceDeck(deck)}
          >
            <Text style={styles.playButtonText}>PLAY</Text>
          </Pressable>
        </View>
      ))}

      <View style={styles.marketplaceActions}>
        <Pressable
          style={styles.publishButton}
          onPress={() => router.push('/marketplace-publish')}
        >
          <Text style={styles.publishButtonText}>Publish a deck</Text>
        </Pressable>
        <Pressable
          style={styles.importButton}
          onPress={() => setShowImport((v) => !v)}
        >
          <Text style={styles.importButtonText}>Import a deck</Text>
        </Pressable>
      </View>

      {showImport && (
        <View style={styles.importBox}>
          <Text style={styles.importLabel}>
            Paste the import code someone shared with you:
          </Text>
          <TextInput
            style={[styles.importInput]}
            placeholder="ACTUP1.…"
            placeholderTextColor={COLORS.muted}
            value={importCode}
            onChangeText={setImportCode}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
          />
          {importError && (
            <Text style={styles.importError}>{importError}</Text>
          )}
          {importedOk && <Text style={styles.importOk}>{importedOk}</Text>}
          <Pressable
            style={styles.importGoButton}
            disabled={!importCode.trim()}
            onPress={doImport}
          >
            <Text style={styles.importGoButtonText}>Import deck</Text>
          </Pressable>
        </View>
      )}

      <Pressable
        style={styles.restoreButton}
        onPress={() => void shop.restore()}
      >
        <Text style={styles.restoreButtonText}>Restore purchases</Text>
      </Pressable>

      <Text style={styles.note}>
        Prices in USD — your store shows them in local currency at checkout.
        Single decks are one-time purchases. World Pass is a subscription
        ($14.99/month or $99.99/year, cancel anytime) covering every deck
        now and every deck we add. Or the Lifetime Pass — $199.99 once,
        yours forever.
      </Text>

      <Pressable onPress={() => router.back()}>
        <Text style={styles.backLink}>← Back</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 6,
    marginBottom: 20,
  },
  devBanner: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.yellow,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  devBannerText: {
    color: COLORS.yellow,
    fontSize: 13,
    lineHeight: 19,
  },
  offlineBanner: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  offlineBannerText: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  errorBanner: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.red,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  errorBannerText: {
    color: COLORS.red,
    fontSize: 13,
    lineHeight: 19,
  },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 20,
    marginBottom: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  cardComingSoon: {
    opacity: 0.55,
  },
  worldPassCard: {
    flexDirection: 'column',
    alignItems: 'stretch',
    borderColor: COLORS.yellow,
    borderWidth: 2,
  },
  worldPassKicker: {
    color: COLORS.yellow,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 6,
  },
  worldPassNote: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  manageNote: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 19,
    marginTop: 2,
  },
  cardMeta: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  playButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  playButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  buyButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  lifetimeButton: {
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  lifetimeButtonText: {
    color: COLORS.yellow,
    fontSize: 16,
    fontWeight: '900',
  },
  lifetimeNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  periodButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  periodButtonActive: {
    borderColor: COLORS.yellow,
  },
  periodButtonText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '800',
  },
  periodButtonTextActive: {
    color: COLORS.yellow,
  },
  buyButtonSmall: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minWidth: 86,
    alignItems: 'center',
  },
  buyButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
  },
  ownedBadge: {
    borderWidth: 1,
    borderColor: COLORS.green,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 14,
    alignItems: 'center',
  },
  ownedBadgeText: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  soonBadge: {
    borderWidth: 1,
    borderColor: COLORS.muted,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  soonBadgeText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  restoreButton: {
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  marketplaceCard: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  miniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 10,
  },
  miniLink: {
    color: COLORS.yellow,
    fontSize: 14,
    fontWeight: '700',
  },
  miniLinkDanger: {
    color: COLORS.red,
    fontSize: 14,
    fontWeight: '700',
  },
  marketplaceActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  publishButton: {
    flex: 1,
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  publishButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
  },
  importButton: {
    flex: 1,
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  importButtonText: {
    color: COLORS.yellow,
    fontSize: 16,
    fontWeight: '900',
  },
  importBox: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  importLabel: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  importInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
    minHeight: 64,
  },
  importError: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  importOk: {
    color: COLORS.green,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  importGoButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  importGoButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
  },
  restoreButtonText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  note: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 18,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
