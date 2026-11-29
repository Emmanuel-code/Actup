/**
 * On-device usage stats — a small, append-only event log in AsyncStorage.
 *
 * ON-DEVICE ONLY: nothing here leaves the phone. No network calls, no
 * third-party SDK, no account, no identifiers. Events carry only counts
 * and deck ids — never words, never transcripts, never mic data, never
 * the player's Gemini key. The log exists so Settings can show the
 * player their own totals (games played, words guessed, decks used)
 * and so a future release step (PostHog — see the README) has the same
 * event names to forward, if the player ever opts in.
 *
 * The log is capped (oldest events drop off) so it can never grow
 * without bound. Clearing it from Settings wipes it entirely.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export type AnalyticsEventType =
  | 'game_started'
  | 'round_completed'
  | 'hint_used'
  | 'deck_unlocked'
  | 'ai_deck_generated'
  | 'store_opened'
  | 'world_pass_subscribed'
  | 'daily_played'
  | 'solo_started'
  | 'solo_completed'
  | 'marketplace_deck_published'
  | 'marketplace_deck_shared'
  | 'marketplace_deck_imported'
  | 'marketplace_deck_purchased'
  | 'marketplace_sale_simulated'
  | 'events_opened'
  | 'tournament_round_completed'
  | 'tournament_champion'
  | 'battle_started'
  | 'battle_completed'
  | 'tv_mode_started'
  | 'tv_mode_joined';

export type AnalyticsEvent = {
  /** Event name. */
  type: AnalyticsEventType;
  /** When it happened (epoch ms). */
  at: number;
  /** Deck id, for game/store events. No words, no topics. */
  deckId?: string;
  /** Words guessed in the round (round_completed only). */
  wordsGuessed?: number;
  /** Round length in seconds (round_completed only). */
  durationSeconds?: number;
  /** Store product id, e.g. 'actup_deck_ghana' (deck_unlocked only). */
  productId?: string;
  /** World Pass billing period (world_pass_subscribed only) — 'lifetime'
   * for the one-time Lifetime Pass purchase. */
  billingPeriod?: 'monthly' | 'yearly' | 'lifetime';
  /** Play style for game rounds: 'humit' when the round was a hum-it
   * round on a song deck (game_started / round_completed only). */
  mode?: 'humit';
  /** 'gemini' when the words came from Gemini, 'sample' for a bundled sample deck, 'local' for the offline hint fallback (hint_used only). */
  source?: 'gemini' | 'sample' | 'local';
  /** Whether the daily word round was won (daily_played only). */
  won?: boolean;
};

export type EventData = Omit<AnalyticsEvent, 'type' | 'at'>;

const STORAGE_KEY = 'actup:analytics:v1';
/** Oldest events drop off past this — the log stays small forever. */
const MAX_EVENTS = 500;

export async function getEvents(): Promise<AnalyticsEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalyticsEvent[]) : [];
  } catch {
    return [];
  }
}

/**
 * Append one event. Fire-and-forget by design — callers use
 * `void logEvent(...)` and a storage failure never breaks gameplay.
 */
export async function logEvent(
  type: AnalyticsEventType,
  data: EventData = {},
): Promise<void> {
  try {
    const events = await getEvents();
    events.push({ type, at: Date.now(), ...data });
    const trimmed =
      events.length > MAX_EVENTS
        ? events.slice(events.length - MAX_EVENTS)
        : events;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Analytics must never break the game — swallow storage errors.
  }
}

export type UsageStats = {
  /** Rounds finished. */
  gamesPlayed: number;
  /** Words guessed across all rounds. */
  totalWordsGuessed: number;
  /** Distinct decks played. */
  decksUsed: string[];
  /** AI decks saved (Gemini + sample). */
  aiDecksGenerated: number;
  /** Single decks unlocked. */
  decksUnlocked: number;
  /** World Pass subscriptions + Lifetime Pass purchases started (test or real). */
  worldPassSubscribed: number;
  /** Store screens opened. */
  storeOpens: number;
  /** Daily word rounds finished. */
  dailyPlayed: number;
  /** Daily word rounds won. */
  dailyWins: number;
  /** Solo rounds finished. */
  soloGamesPlayed: number;
  /** Words guessed across solo rounds. */
  soloWordsGuessed: number;
  /** Marketplace decks published by this player. */
  marketplaceDecksPublished: number;
  /** Simulated marketplace sales recorded (test only). */
  marketplaceSales: number;
  /** Weekly tournament rounds finished (on-device bracket). */
  tournamentRoundsPlayed: number;
  /** Weekly tournaments won (final cleared). */
  tournamentChampions: number;
  /** Battle-mode games finished (both teams played). */
  battlesCompleted: number;
};

export const EMPTY_STATS: UsageStats = {
  gamesPlayed: 0,
  totalWordsGuessed: 0,
  decksUsed: [],
  aiDecksGenerated: 0,
  decksUnlocked: 0,
  worldPassSubscribed: 0,
  storeOpens: 0,
  dailyPlayed: 0,
  dailyWins: 0,
  soloGamesPlayed: 0,
  soloWordsGuessed: 0,
  marketplaceDecksPublished: 0,
  marketplaceSales: 0,
  tournamentRoundsPlayed: 0,
  tournamentChampions: 0,
  battlesCompleted: 0,
};

export async function getUsageStats(): Promise<UsageStats> {
  const events = await getEvents();
  const stats: UsageStats = { ...EMPTY_STATS, decksUsed: [] };
  const seenDecks = new Set<string>();
  for (const event of events) {
    switch (event.type) {
      case 'round_completed':
        stats.gamesPlayed += 1;
        stats.totalWordsGuessed += event.wordsGuessed ?? 0;
        if (event.deckId) seenDecks.add(event.deckId);
        break;
      case 'ai_deck_generated':
        stats.aiDecksGenerated += 1;
        break;
      case 'deck_unlocked':
        stats.decksUnlocked += 1;
        break;
      case 'world_pass_subscribed':
        stats.worldPassSubscribed += 1;
        break;
      case 'store_opened':
        stats.storeOpens += 1;
        break;
      case 'daily_played':
        stats.dailyPlayed += 1;
        if (event.won) stats.dailyWins += 1;
        break;
      case 'solo_completed':
        stats.soloGamesPlayed += 1;
        stats.soloWordsGuessed += event.wordsGuessed ?? 0;
        break;
      case 'marketplace_deck_published':
        stats.marketplaceDecksPublished += 1;
        break;
      case 'marketplace_sale_simulated':
        stats.marketplaceSales += 1;
        break;
      case 'tournament_round_completed':
        stats.tournamentRoundsPlayed += 1;
        break;
      case 'tournament_champion':
        stats.tournamentChampions += 1;
        break;
      case 'battle_completed':
        stats.battlesCompleted += 1;
        break;
      case 'events_opened':
      case 'battle_started':
      case 'marketplace_deck_imported':
      case 'marketplace_deck_purchased':
        break;
      case 'solo_started':
        break;
      case 'game_started':
        break;
    }
  }
  stats.decksUsed = [...seenDecks];
  return stats;
}

/** Wipe the whole log. Settings → Usage stats → Clear. */
export async function clearEvents(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do — a failed clear just leaves the log in place.
  }
}
