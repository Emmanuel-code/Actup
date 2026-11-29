/**
 * Hum-it mode (Extras) — friends hum a song, the player guesses the
 * song title by voice.
 *
 * A play style for SONG decks only: 90s Hits now, and the Music deck
 * when it lands (registry marks both with `songDeck: true`). The round
 * reuses the normal game screen with `mode=humit` — the phone shows
 * the song title outward to the friends, the instruction reads
 * "Hum it — no words!", and the player shouts the title. The matcher
 * already matches spoken titles; this module adds only the two things
 * song titles need that plain words do not:
 *
 * - A "The …" strip: players shout "Macarena", not "The Macarena".
 *   Titles starting with "The" match with or without it.
 * - A singable-titles filter: a hum-it round can only show titles
 *   that are songs. The filter drops entries that cannot be a title
 *   (blank, numbers-only, a bare year) — and the 90s Hits list was
 *   checked by hand: all 50 entries are real 90s song titles, so all
 *   50 pass. If a future list sneaks in an artist name or a
 *   non-title, the filter cannot tell — that list needs a human
 *   check, same as the Twi list. The filter is the safety net, not
 *   the curator.
 *
 * Hints in hum-it mode are the local fallback ONLY — never a Gemini
 * action description, because there is nothing to act. `humItHint`
 * is "Hum the chorus" + word count + first letter + deck name, via
 * the existing `localHint` with no action phrase.
 *
 * Pure functions — no React Native — so they run in node tests.
 */
import { localHint } from './hints';
import { matchesGuess, normalize } from './matcher';

/**
 * The singable titles of a song deck's word list. Drops entries that
 * cannot be a song title: blank, numbers-only (e.g. "1994"), or a
 * bare four-digit year. Everything with at least one letter stays —
 * including parenthetical titles like "Blue (Da Ba Dee)" and
 * "Everybody (Backstreet's Back)", which the matcher handles by
 * stripping punctuation.
 */
export function singableTitles(words: string[]): string[] {
  return words.filter((word) => {
    const trimmed = word.trim();
    if (trimmed.length === 0) return false;
    if (!/[a-zA-Z]/.test(trimmed)) return false;
    if (/^\d{4}$/.test(trimmed)) return false;
    return true;
  });
}

/**
 * Does the spoken text count as a guess of this song title?
 *
 * Same forgiving match as a normal round (contiguous phrase, or all
 * keywords in any order for multi-word titles), except a leading
 * "The" on the title is optional: "The Macarena" matches a spoken
 * "macarena", and a spoken "the macarena" still matches too.
 */
export function matchesSongTitle(spoken: string, title: string): boolean {
  if (matchesGuess(spoken, title)) return true;
  const normalized = normalize(title);
  if (!normalized.startsWith('the ')) return false;
  const withoutThe = normalized.slice(4).trim();
  if (withoutThe.length === 0) return false;
  return matchesGuess(spoken, withoutThe);
}

/**
 * The hum-it hint: a humming nudge + the offline clue (word count,
 * first letter, deck name). No action phrase, no Gemini — there is
 * nothing to act, and the hint must never say the title.
 */
export function humItHint(title: string, deckTitle?: string): string {
  return `Hum the chorus · ${localHint(title, deckTitle)}`;
}
