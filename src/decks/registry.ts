import everydayWords from './everyday.json';
import ghanaWords from './ghana.json';
import nigeriaWords from './nigeria.json';
import moviesWords from './movies.json';
import ninetiesWords from './nineties.json';
import twiWords from './twi.json';
import frenchWords from './french.json';
import spanishWords from './spanish.json';
import ukWords from './uk.json';
import usWords from './us.json';
import canadaWords from './canada.json';
import indiaWords from './india.json';
import brazilWords from './brazil.json';
import kenyaWords from './kenya.json';
import southAfricaWords from './south-africa.json';
import australiaWords from './australia.json';
import franceWords from './france.json';
import germanyWords from './germany.json';
import spainWords from './spain.json';
import italyWords from './italy.json';
import japanWords from './japan.json';
import chinaWords from './china.json';
import southKoreaWords from './south-korea.json';
import mexicoWords from './mexico.json';
import egyptWords from './egypt.json';
import turkeyWords from './turkey.json';
import argentinaWords from './argentina.json';
import netherlandsWords from './netherlands.json';
import tournamentWords from './tournament.json';
import creatorSampleWords from './creator-sample.json';
import teamPackSchoolWords from './teampack-school.json';
import teamPackChurchWords from './teampack-church.json';
import teamPackCompanyWords from './teampack-company.json';
import type { CreatorInfo } from '../game/creatorDecks';
import type { TeamPackInfo } from '../game/teamPacks';
import type { DeckLanguage } from '../game/languages';
import { useAiDecksStore } from '../store/useAiDecksStore';
import {
  SEED_MARKETPLACE_DECKS,
  useCreatorStore,
} from '../store/useCreatorStore';

export type DeckMeta = {
  id: string;
  title: string;
  subtitle: string;
  /**
   * Words in the deck. Empty for decks that are not built yet — they show
   * as "coming soon" in the store until their words land.
   */
  words: string[];
  /**
   * True until the deck is free or owned. Everyday is free for everyone;
   * a country's own edition is free for players from that country (see
   * src/iap/shop.ts); everything else unlocks after purchase.
   */
  locked: boolean;
  /** Store price label, e.g. "$4.99". Unset for free / coming-soon decks. */
  price?: string;
  /** Price in US dollars, used by the store. */
  priceUsd?: number;
  /** Google Play / App Store product id. Unset until the product exists. */
  productId?: string;
  /** Home country this deck belongs to, e.g. 'ghana'. Unset for global decks. */
  countryId?: string;
  continentId?: string;
  /**
   * Short action-flavoured phrase for the offline hint, e.g. "Act out
   * the famous scene". It tells friends HOW to act a word from this
   * deck out — the same shape as the Gemini action-description hint.
   * Unset for decks with no good generic action (AI decks).
   */
  actionHint?: string;
  /** No words yet — shown as "coming soon", not purchasable. */
  comingSoon?: boolean;
  /**
   * The language the deck is played in. Defaults to 'en' when unset.
   * The game screen passes the matching speech-recognition locale to
   * the mic (see src/game/languages.ts), and the deck card shows a
   * small label. Twi + French + Spanish are live; Ga, Ewe, Hausa are
   * coming-soon entries below.
   */
  language?: DeckLanguage;
  /**
   * Creator deck (Phase 7): who made it. Set for influencer /
   * celebrity decks — the store and deck screens show "Creator Deck"
   * + the name. A real person's name goes here ONLY once that creator
   * has agreed; the sample deck uses the generic "Sample Creator".
   */
  creator?: CreatorInfo;
  /**
   * Limited-time window end (ISO date, YYYY-MM-DD), if the deck is a
   * limited-time creator deck. An expired limited deck can no longer
   * be bought, but a deck already owned stays playable — see
   * src/game/creatorDecks.ts for the rule.
   */
  limitedUntil?: string;
  /**
   * B2B team-building pack (Phase 8): who the pack is made for.
   * Set for the School / Church / Company packs — event-friendly,
   * clean, group-play word lists. The store groups team packs under
   * one "Team Packs" section; the deck list shows the audience label.
   */
  teamPack?: TeamPackInfo;
  /**
   * Song deck (Extras — hum-it mode): the words are song titles and
   * the deck offers a "Hum it" play style on its deck card (friends
   * hum the song, the player shouts the title). Set for 90s Hits now
   * and for the Music deck when its words land. A deck without this
   * flag has no hum-it entry — the game screen's `mode=humit` param
   * is only ever routed from a song deck's card.
   */
  songDeck?: boolean;
};

export const DECKS: DeckMeta[] = [
  {
    id: 'everyday',
    title: 'Everyday',
    subtitle: 'Actions, animals & things',
    words: everydayWords,
    locked: false,
    actionHint: 'Act it out with your body',
  },
  {
    id: 'ghana',
    title: 'Ghana Edition',
    subtitle: 'Azonto, fufu, tro-tro & more',
    words: ghanaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_ghana',
    countryId: 'ghana',
    continentId: 'africa',
    actionHint: 'Act it the Ghanaian way — dance it, mime it, show it',
  },
  {
    id: 'nigeria',
    title: 'Nigeria Edition',
    subtitle: 'Shaku shaku, suya, danfo & more',
    words: nigeriaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_nigeria',
    countryId: 'nigeria',
    continentId: 'africa',
    actionHint: 'Act it the Naija way — dance it, mime it, show it',
  },
  // --- International country editions (global, not Africa alone) ---
  // One 50-word local edition per picker country, $4.99 one-time.
  // Each is FREE for its home country (countryId — see shop.ts).
  {
    id: 'uk',
    title: 'UK Edition',
    subtitle: 'Fish and chips, red buses & more',
    words: ukWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_uk',
    countryId: 'uk',
    continentId: 'europe',
    actionHint: 'Act it the British way — mime it, show it',
  },
  {
    id: 'us',
    title: 'USA Edition',
    subtitle: 'Hot dogs, Hollywood & more',
    words: usWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_us',
    countryId: 'us',
    continentId: 'north-america',
    actionHint: 'Act it the American way — mime it, show it',
  },
  {
    id: 'canada',
    title: 'Canada Edition',
    subtitle: 'Hockey, maple syrup & more',
    words: canadaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_canada',
    countryId: 'canada',
    continentId: 'north-america',
    actionHint: 'Act it the Canadian way — mime it, show it',
  },
  {
    id: 'india',
    title: 'India Edition',
    subtitle: 'Bollywood, cricket & more',
    words: indiaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_india',
    countryId: 'india',
    continentId: 'asia',
    actionHint: 'Act it the Indian way — dance it, mime it, show it',
  },
  {
    id: 'brazil',
    title: 'Brazil Edition',
    subtitle: 'Samba, Carnival & more',
    words: brazilWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_brazil',
    countryId: 'brazil',
    continentId: 'south-america',
    actionHint: 'Act it the Brazilian way — dance it, mime it, show it',
  },
  {
    id: 'kenya',
    title: 'Kenya Edition',
    subtitle: 'Safari, marathon & more',
    words: kenyaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_kenya',
    countryId: 'kenya',
    continentId: 'africa',
    actionHint: 'Act it the Kenyan way — mime it, show it',
  },
  {
    id: 'south-africa',
    title: 'South Africa Edition',
    subtitle: 'Braai, rugby & more',
    words: southAfricaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_south_africa',
    countryId: 'south-africa',
    continentId: 'africa',
    actionHint: 'Act it the South African way — mime it, show it',
  },
  {
    id: 'australia',
    title: 'Australia Edition',
    subtitle: 'Surfing, kangaroos & more',
    words: australiaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_australia',
    countryId: 'australia',
    continentId: 'oceania',
    actionHint: 'Act it the Aussie way — mime it, show it',
  },
  {
    id: 'france',
    title: 'France Edition',
    subtitle: 'Eiffel Tower, croissants & more',
    words: franceWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_france',
    countryId: 'france',
    continentId: 'europe',
    actionHint: 'Act it the French way — mime it, show it',
  },
  {
    id: 'germany',
    title: 'Germany Edition',
    subtitle: 'Oktoberfest, pretzels & more',
    words: germanyWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_germany',
    countryId: 'germany',
    continentId: 'europe',
    actionHint: 'Act it the German way — mime it, show it',
  },
  {
    id: 'spain',
    title: 'Spain Edition',
    subtitle: 'Flamenco, paella & more',
    words: spainWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_spain',
    countryId: 'spain',
    continentId: 'europe',
    actionHint: 'Act it the Spanish way — dance it, mime it, show it',
  },
  {
    id: 'italy',
    title: 'Italy Edition',
    subtitle: 'Pizza, gondolas & more',
    words: italyWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_italy',
    countryId: 'italy',
    continentId: 'europe',
    actionHint: 'Act it the Italian way — mime it, show it',
  },
  {
    id: 'japan',
    title: 'Japan Edition',
    subtitle: 'Sumo, sushi & more',
    words: japanWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_japan',
    countryId: 'japan',
    continentId: 'asia',
    actionHint: 'Act it the Japanese way — mime it, show it',
  },
  {
    id: 'china',
    title: 'China Edition',
    subtitle: 'Dragons, dumplings & more',
    words: chinaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_china',
    countryId: 'china',
    continentId: 'asia',
    actionHint: 'Act it the Chinese way — mime it, show it',
  },
  {
    id: 'south-korea',
    title: 'South Korea Edition',
    subtitle: 'K-pop, kimchi & more',
    words: southKoreaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_south_korea',
    countryId: 'south-korea',
    continentId: 'asia',
    actionHint: 'Act it the Korean way — dance it, mime it, show it',
  },
  {
    id: 'mexico',
    title: 'Mexico Edition',
    subtitle: 'Mariachi, tacos & more',
    words: mexicoWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_mexico',
    countryId: 'mexico',
    continentId: 'north-america',
    actionHint: 'Act it the Mexican way — dance it, mime it, show it',
  },
  {
    id: 'egypt',
    title: 'Egypt Edition',
    subtitle: 'Pyramids, pharaohs & more',
    words: egyptWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_egypt',
    countryId: 'egypt',
    continentId: 'africa',
    actionHint: 'Act it the Egyptian way — mime it, show it',
  },
  {
    id: 'turkey',
    title: 'Turkey Edition',
    subtitle: 'Bazaars, balloons & more',
    words: turkeyWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_turkey',
    countryId: 'turkey',
    continentId: 'europe',
    actionHint: 'Act it the Turkish way — mime it, show it',
  },
  {
    id: 'argentina',
    title: 'Argentina Edition',
    subtitle: 'Tango, asado & more',
    words: argentinaWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_argentina',
    countryId: 'argentina',
    continentId: 'south-america',
    actionHint: 'Act it the Argentinian way — dance it, mime it, show it',
  },
  {
    id: 'netherlands',
    title: 'Netherlands Edition',
    subtitle: 'Tulips, windmills & more',
    words: netherlandsWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_netherlands',
    countryId: 'netherlands',
    continentId: 'europe',
    actionHint: 'Act it the Dutch way — mime it, show it',
  },
  {
    id: 'movies',
    title: 'Movies',
    subtitle: 'Films, stars & famous scenes',
    words: moviesWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_movies',
    actionHint: 'Act out the famous scene',
  },
  {
    id: 'nineties',
    title: '90s Hits',
    subtitle: 'The songs everyone still knows',
    words: ninetiesWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_90s',
    actionHint: 'Hum it or dance to it',
    songDeck: true,
  },
  {
    id: 'twi',
    // FIRST VERSION — the Twi word list has NOT been reviewed by a
    // native speaker yet. It must be checked by one before release:
    // spelling (ɛ/ɔ), everyday usage, and that every phrase is actable.
    // See the README (Phase 6) — the same note lives there.
    title: 'Twi Edition',
    subtitle: 'Akwaaba, fufu, Adowa & more — in Twi',
    words: twiWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_twi',
    language: 'tw',
    actionHint: 'Act it the Ghanaian way — dance it, mime it, show it',
  },
  {
    id: 'french',
    title: 'French Edition',
    subtitle: 'Baguettes, tango & Paris — en français',
    words: frenchWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_french',
    language: 'fr',
    actionHint: 'Act it out with a French flair',
  },
  {
    // SAMPLE / PLACEHOLDER creator deck (Phase 7) — NOT a real person.
    // "Sample Creator" is a generic name proving the format: a creator
    // deck shows "Creator Deck · Sample Creator" and a "Limited time"
    // label in the store and on the deck list. A real creator's name
    // goes here only once that creator has agreed — never invent one.
    // Free, so it proves the format without a purchase; the limited
    // window ends 31 Dec 2027, and as a free deck it stays playable
    // after that ("yours to keep" — see src/game/creatorDecks.ts).
    id: 'creator-sample',
    title: 'Creator Spotlight — Sample Deck',
    subtitle: 'A sample creator deck — the format, not a real creator',
    words: creatorSampleWords,
    locked: false,
    creator: { name: 'Sample Creator' },
    limitedUntil: '2027-12-31',
    actionHint: 'Act it out with your body',
  },
  // --- B2B team-building packs (Phase 8) ---
  // Event-friendly, clean, group-play word lists for schools,
  // churches and companies — 50 words each, $49.99 one-time (B2B
  // pricing: these are event packs, not consumer decks). Bulk / org
  // licensing, invoicing and org accounts are a LATER step (see the
  // README, Phase 8): for now a pack is bought like any deck, and
  // World Pass covers them like any deck.
  {
    id: 'teampack-school',
    title: 'School Team Pack',
    subtitle: 'Classroom & campus words — great for school events',
    words: teamPackSchoolWords,
    locked: true,
    price: '$49.99',
    priceUsd: 49.99,
    productId: 'actup_teampack_school',
    teamPack: { audience: 'school', eventFriendly: true },
    actionHint: 'Act it out with your body',
  },
  {
    id: 'teampack-church',
    title: 'Church Team Pack',
    subtitle: 'Fellowship & community words — warm and general',
    words: teamPackChurchWords,
    locked: true,
    price: '$49.99',
    priceUsd: 49.99,
    productId: 'actup_teampack_church',
    teamPack: { audience: 'church', eventFriendly: true },
    actionHint: 'Act it out with your body',
  },
  {
    id: 'teampack-company',
    title: 'Company Team Pack',
    subtitle: 'Office & teamwork words — great for team days',
    words: teamPackCompanyWords,
    locked: true,
    price: '$49.99',
    priceUsd: 49.99,
    productId: 'actup_teampack_company',
    teamPack: { audience: 'company', eventFriendly: true },
    actionHint: 'Act it out with your body',
  },
  {
    id: 'music',
    title: 'Music',
    subtitle: 'Singers, bands & instruments',
    words: [],
    locked: true,
    comingSoon: true,
    actionHint: 'Hum it or mime the instrument',
    songDeck: true,
  },
  {
    id: 'football',
    title: 'Football',
    subtitle: 'Players, clubs & the beautiful game',
    words: [],
    locked: true,
    comingSoon: true,
    actionHint: 'Act out the move on the pitch',
  },
  // --- Coming-soon language decks (Phase 6) ---
  // No words yet — they show as "coming soon", same as Music/Football.
  // HOW TO ADD A LANGUAGE DECK (the pattern for Ga, Ewe, Hausa,
  // and any later language):
  //   1. Add the word list as src/decks/<language>.json (50 actable
  //      words, reviewed by a native speaker before release).
  //   2. Import it above and add a registry entry like Twi/French:
  //      id, title, subtitle, words, locked: true, price '$4.99',
  //      priceUsd 4.99, productId 'actup_deck_<language>',
  //      language '<code>' — then remove `comingSoon`.
  //   3. Create the product id in Play Console (README flip checklist)
  //      and add the speech locale in src/game/languages.ts if the
  //      language is not there yet.
  //   4. The mic + matcher follow automatically: the game screen reads
  //      deck.language, the matcher already strips diacritics.
  {
    id: 'ga',
    title: 'Ga Edition',
    subtitle: 'Accra words, local laughs — on the way',
    words: [],
    locked: true,
    comingSoon: true,
    language: 'ga',
    actionHint: 'Act it the Ga way — dance it, mime it, show it',
  },
  {
    id: 'ewe',
    title: 'Ewe Edition',
    subtitle: 'Volta words, local laughs — on the way',
    words: [],
    locked: true,
    comingSoon: true,
    language: 'ee',
    actionHint: 'Act it the Ewe way — dance it, mime it, show it',
  },
  {
    id: 'hausa',
    title: 'Hausa Edition',
    subtitle: 'Northern words, local laughs — on the way',
    words: [],
    locked: true,
    comingSoon: true,
    language: 'ha',
    actionHint: 'Act it the Hausa way — dance it, mime it, show it',
  },
  {
    id: 'spanish',
    title: 'Spanish Edition',
    subtitle: 'Fiesta words, en español',
    words: spanishWords,
    locked: true,
    price: '$4.99',
    priceUsd: 4.99,
    productId: 'actup_deck_spanish',
    language: 'es',
    actionHint: 'Act it out with Spanish flair',
  },
];

/**
 * World Pass — the full bundle, as a SUBSCRIPTION (decided 29 Nov 2026).
 *
 * Subscribers get every deck now, plus every new pack as it ships — that
 * is the whole point. Single decks are bought once and stay bought; the
 * bundle keeps paying because the packs keep coming. If new packs stop
 * shipping, the subscription stops earning its keep — that is the deal
 * with the player, and the README says so.
 *
 * Prices $14.99/month or $99.99/year (yearly saves ~44% — $179.88 if
 * paid monthly) — confirmed 29 Nov 2026, highest-end grid.
 */
export const WORLD_PASS = {
  productId: 'actup_world_pass_monthly',
  yearlyProductId: 'actup_world_pass_yearly',
  title: 'World Pass',
  subtitle:
    'Every deck now + every new pack as it ships. $14.99 a month or $99.99 a year, cancel anytime.',
  price: '$14.99/mo',
  priceUsd: 14.99,
  yearlyPrice: '$99.99/yr',
  yearlyPriceUsd: 99.99,
  /** The bundle is a subscription; single decks are one-time purchases. */
  type: 'subscription',
} as const;

/**
 * Lifetime Pass — the full bundle, as a ONE-TIME purchase (added 29 Nov
 * 2026, highest-end grid: $199.99 once).
 *
 * Same access as World Pass (every deck now + every new pack as it
 * ships, AI decks included) but permanent: pay once, never renews,
 * never lapses. It is NOT a subscription — it must never go through
 * the subscription fetch or the active-subscription check. It is
 * recognised by the same access checks as the World Pass (see
 * src/iap/shop.ts): buying it sets worldPass true AND records it in
 * ownedProductIds, and the live re-checks guard against flipping it
 * off.
 */
export const LIFETIME_PASS = {
  productId: 'actup_lifetime_pass',
  title: 'Lifetime Pass',
  subtitle:
    'Every deck now + every new pack, forever. $199.99 once — no renewal, yours for life.',
  price: '$199.99',
  priceUsd: 199.99,
  /** One-time purchase, like a deck — not a subscription. */
  type: 'one-time',
} as const;

/** Both World Pass subscription product ids (monthly + yearly). */
export const WORLD_PASS_PRODUCT_IDS: string[] = [
  WORLD_PASS.productId,
  WORLD_PASS.yearlyProductId,
];

/** Every product id that must exist in Play Console / App Store Connect. */
export const STORE_PRODUCT_IDS: string[] = [
  ...DECKS.filter((d) => d.productId).map((d) => d.productId as string),
  ...WORLD_PASS_PRODUCT_IDS,
  LIFETIME_PASS.productId,
];

/**
 * The weekly tournament deck (Phase 7). It is NOT in DECKS — it never
 * shows on the deck list or in the store. It is only playable through
 * the weekly tournament (Events screen), which rotates through it
 * plus the built-in decks (see src/game/tournament.ts). Free during
 * its tournament week, like the season decks in the design doc.
 */
export const TOURNAMENT_DECK: DeckMeta = {
  id: 'tournament',
  title: 'Tournament Deck',
  subtitle: 'The weekly bracket deck — 50 words',
  words: tournamentWords,
  locked: false,
  actionHint: 'Act it out with your body',
};

/**
 * Find a deck by id; falls back to Everyday for unknown ids.
 * AI decks (ids starting 'ai-') resolve from the player's own decks —
 * they are real decks: same words, same freshness, same game screen.
 * Marketplace decks (ids starting 'mp-') resolve from the seed decks
 * plus the player's published + imported decks.
 * The tournament deck ('tournament') resolves from TOURNAMENT_DECK.
 */
export function getDeck(id: string | undefined): DeckMeta {
  if (id === TOURNAMENT_DECK.id) return TOURNAMENT_DECK;
  const builtin = DECKS.find((deck) => deck.id === id);
  if (builtin) return builtin;
  const ai = useAiDecksStore
    .getState()
    .decks.find((deck) => deck.id === id);
  if (ai) {
    return {
      id: ai.id,
      title: ai.title,
      subtitle: `AI deck · ${ai.words.length} words`,
      words: ai.words,
      locked: false,
    };
  }
  const marketplace = [
    ...SEED_MARKETPLACE_DECKS,
    ...useCreatorStore.getState().published,
    ...useCreatorStore.getState().imported,
  ].find((deck) => deck.id === id);
  if (marketplace) {
    return {
      id: marketplace.id,
      title: marketplace.title,
      subtitle: marketplace.subtitle,
      words: marketplace.words,
      locked: false,
      language: marketplace.language,
    };
  }
  return DECKS[0];
}

/** The local-edition deck for a country, if one is built yet. */
export function getDeckByCountry(countryId: string | null): DeckMeta | undefined {
  if (!countryId) return undefined;
  return DECKS.find((deck) => deck.countryId === countryId);
}
