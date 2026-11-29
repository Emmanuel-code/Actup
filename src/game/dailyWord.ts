/**
 * The daily word — one global word a day, the same word for every
 * player, with no server and no network.
 *
 * The word is picked deterministically from the date: the date string
 * (local YYYY-MM-DD) is hashed and the hash picks an index into the
 * word list. Same date → same word, on every phone, forever, offline.
 * A different word list (e.g. the kids list) gives a different daily
 * word for the same date, which is fine — the word is "the day's word
 * for the words you play with".
 *
 * Pure functions — no React Native — so they run in node tests
 * (see scripts/phase5-check.sh).
 */

/** Local date as YYYY-MM-DD. Local, not UTC: the "day" is the player's day. */
export function dateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Today's date key. */
export function todayKey(now: Date = new Date()): string {
  return dateKey(now);
}

/**
 * FNV-1a hash — small, deterministic, and spreads consecutive date
 * strings ("2026-11-29", "2026-11-30") across the list instead of
 * landing on neighbouring words.
 */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The daily word for a date key, from `words`. Every player with the
 * same word list and the same date gets the same word. Throws on an
 * empty list — a daily word needs words to pick from.
 */
export function dailyWordForDate(
  words: readonly string[],
  key: string,
): string {
  if (words.length === 0) {
    throw new Error('dailyWordForDate needs a non-empty word list');
  }
  return words[hashString(key) % words.length];
}

/** Today's word, from `words`. */
export function dailyWord(
  words: readonly string[],
  now: Date = new Date(),
): string {
  return dailyWordForDate(words, todayKey(now));
}
