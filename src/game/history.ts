/**
 * Deck freshness — the answer to "I don't want the same deck twice".
 *
 * After every round we remember which words were shown, per deck, in
 * AsyncStorage. The next rounds then:
 *   - shuffle differently every time (see queue.ts),
 *   - hold back words seen in the last few rounds, so they don't come up
 *     again immediately,
 *   - never repeat the previous round's order.
 *
 * History is capped so storage stays tiny: only the last few rounds per
 * deck are kept.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'actup:deck-history:v1';

/** How many past rounds we remember per deck. */
const ROUNDS_KEPT = 5;

/** Words seen within this many recent rounds are held back. */
const HELD_BACK_ROUNDS = 3;

export type DeckHistory = {
  /** Words shown per round, newest first. */
  rounds: string[][];
  /** The exact word order of the last round played. */
  lastOrder: string[];
};

const EMPTY_HISTORY: DeckHistory = { rounds: [], lastOrder: [] };

type AllHistory = Record<string, DeckHistory>;

async function loadAll(): Promise<AllHistory> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AllHistory;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function saveAll(all: AllHistory): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // History is a nice-to-have; a failed write must never break a round.
  }
}

export async function loadDeckHistory(deckId: string): Promise<DeckHistory> {
  const all = await loadAll();
  return all[deckId] ?? EMPTY_HISTORY;
}

/**
 * Record a finished round: the words that were shown, and the order they
 * were shown in. Call once per round, at the end of it.
 */
export async function recordRound(
  deckId: string,
  wordsShown: string[],
  order: string[],
): Promise<void> {
  if (wordsShown.length === 0) return;
  const all = await loadAll();
  const previous = all[deckId] ?? EMPTY_HISTORY;
  const rounds = [wordsShown, ...previous.rounds].slice(0, ROUNDS_KEPT);
  all[deckId] = { rounds, lastOrder: order };
  await saveAll(all);
}

/** Words seen in the last few rounds — the queue holds these back. */
export function heldBackWords(history: DeckHistory): Set<string> {
  const held = new Set<string>();
  for (const round of history.rounds.slice(0, HELD_BACK_ROUNDS)) {
    for (const word of round) held.add(word);
  }
  return held;
}
