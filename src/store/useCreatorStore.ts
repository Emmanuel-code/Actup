import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import weddingWords from '../decks/marketplace-wedding.json';
import footballWords from '../decks/marketplace-football.json';
import birthdayWords from '../decks/marketplace-birthday.json';
import {
  splitSale,
  type MarketplaceDeck,
} from '../game/marketplace';

/**
 * The creator economy, on-device (Phase 6).
 *
 * NO backend, NO real money: listings, purchases and the ledger all
 * live on this phone. A published deck is shared as an import code;
 * buying a marketplace deck is a simulated (TEST MODE) purchase; the
 * creator ledger tracks sales + the 70% creator cut in simulated
 * dollars, clearly labelled test. Real payouts need a payout provider
 * (e.g. Paystack / Stripe Connect) and a backend to hold real
 * listings — that step is documented in the README and on the
 * marketplace screen, and nothing about it is invented here.
 *
 * Sales of YOUR decks: no other players exist on this phone yet, so a
 * sale is recorded with the clearly-labelled "Simulate a sale (test)"
 * action on a published paid listing — it exercises the ledger math
 * (70/30 split) so it is proven before real sales ever exist.
 */
export type { MarketplaceDeck };

/** Unique id for a newly published or imported deck. */
export function newMarketplaceDeckId(): string {
  return `mp-${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

/** One listing's ledger line: how many sold, what the creator kept. */
export type LedgerLine = {
  /** Simulated sales of this listing. */
  sales: number;
  /** Creator's simulated earnings in whole cents (70% of each sale). */
  creatorCents: number;
  /** Act Up's simulated share in whole cents (30% of each sale). */
  actUpCents: number;
};

/**
 * Bundled community decks so the marketplace is not empty on day one.
 * They are static (not persisted) — buying one only records that this
 * phone owns it. Their creators are sample names, not real people.
 */
export const SEED_MARKETPLACE_DECKS: MarketplaceDeck[] = [
  {
    id: 'mp-seed-wedding-party',
    title: 'Wedding Party',
    subtitle: 'Bouquets, first dances & aunties',
    words: weddingWords,
    language: 'en',
    priceUsd: 0,
    creator: 'Community · Ama',
    source: 'seed',
    createdAt: 0,
  },
  {
    id: 'mp-seed-football-fans',
    title: 'Football Fans',
    subtitle: 'Goals, tackles & trophy lifts',
    words: footballWords,
    language: 'en',
    priceUsd: 1.99,
    creator: 'Community · Kofi',
    source: 'seed',
    createdAt: 0,
  },
  {
    id: 'mp-seed-birthday-bash',
    title: 'Birthday Bash',
    subtitle: 'Cake, candles & silly dances',
    words: birthdayWords,
    language: 'en',
    priceUsd: 0.99,
    creator: 'Community · Efua',
    source: 'seed',
    createdAt: 0,
  },
];

/** Every marketplace deck this phone can play: seeds + yours + imports. */
export function allMarketplaceDecks(state: {
  published: MarketplaceDeck[];
  imported: MarketplaceDeck[];
}): MarketplaceDeck[] {
  return [...SEED_MARKETPLACE_DECKS, ...state.published, ...state.imported];
}

type CreatorState = {
  /** Decks this player published to the marketplace. */
  published: MarketplaceDeck[];
  /** Decks this player imported from someone else's code. */
  imported: MarketplaceDeck[];
  /** Marketplace deck ids this phone owns (bought seeds + free seeds). */
  ownedIds: string[];
  /** The creator ledger: one line per listing id. */
  ledger: Record<string, LedgerLine>;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  publishDeck: (deck: MarketplaceDeck) => void;
  removePublished: (id: string) => void;
  importDeck: (deck: MarketplaceDeck) => void;
  removeImported: (id: string) => void;
  /** Mark a marketplace deck owned (after a simulated purchase). */
  markOwned: (id: string) => void;
  /** Record one simulated sale of a published listing (test only). */
  recordTestSale: (id: string) => void;
};

/** Free seed decks are owned from the start — no purchase needed. */
const FREE_SEED_IDS = SEED_MARKETPLACE_DECKS.filter(
  (d) => d.priceUsd <= 0,
).map((d) => d.id);

export const useCreatorStore = create<CreatorState>()(
  persist(
    (set) => ({
      published: [],
      imported: [],
      ownedIds: [...FREE_SEED_IDS],
      ledger: {},
      hydrated: false,
      publishDeck: (deck) =>
        set((state) => ({
          published: [deck, ...state.published],
          ownedIds: state.ownedIds.includes(deck.id)
            ? state.ownedIds
            : [...state.ownedIds, deck.id],
          ledger: { ...state.ledger, [deck.id]: { sales: 0, creatorCents: 0, actUpCents: 0 } },
        })),
      removePublished: (id) =>
        set((state) => ({
          published: state.published.filter((d) => d.id !== id),
          ownedIds: state.ownedIds.filter((owned) => owned !== id),
          ledger: Object.fromEntries(
            Object.entries(state.ledger).filter(([key]) => key !== id),
          ),
        })),
      importDeck: (deck) =>
        set((state) => ({
          imported: state.imported.some((d) => d.id === deck.id)
            ? state.imported
            : [deck, ...state.imported],
          ownedIds: state.ownedIds.includes(deck.id)
            ? state.ownedIds
            : [...state.ownedIds, deck.id],
        })),
      removeImported: (id) =>
        set((state) => ({
          imported: state.imported.filter((d) => d.id !== id),
          ownedIds: state.ownedIds.filter((owned) => owned !== id),
        })),
      markOwned: (id) =>
        set((state) =>
          state.ownedIds.includes(id)
            ? state
            : { ownedIds: [...state.ownedIds, id] },
        ),
      recordTestSale: (id) =>
        set((state) => {
          const deck = [...state.published, ...SEED_MARKETPLACE_DECKS].find(
            (d) => d.id === id,
          );
          if (!deck || deck.priceUsd <= 0) return state;
          const { creatorCents, actUpCents } = splitSale(deck.priceUsd);
          const prev = state.ledger[id] ?? {
            sales: 0,
            creatorCents: 0,
            actUpCents: 0,
          };
          return {
            ledger: {
              ...state.ledger,
              [id]: {
                sales: prev.sales + 1,
                creatorCents: prev.creatorCents + creatorCents,
                actUpCents: prev.actUpCents + actUpCents,
              },
            },
          };
        }),
    }),
    {
      name: 'actup:creator:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        published: state.published,
        imported: state.imported,
        ownedIds: state.ownedIds,
        ledger: state.ledger,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useCreatorStore.setState({ hydrated: true });
        }
      },
    },
  ),
);

/** Totals across the whole ledger — the creator's simulated earnings. */
export function ledgerTotals(ledger: Record<string, LedgerLine>): {
  sales: number;
  creatorCents: number;
  actUpCents: number;
} {
  let sales = 0;
  let creatorCents = 0;
  let actUpCents = 0;
  for (const line of Object.values(ledger)) {
    sales += line.sales;
    creatorCents += line.creatorCents;
    actUpCents += line.actUpCents;
  }
  return { sales, creatorCents, actUpCents };
}
