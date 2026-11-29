/**
 * Stuck hints for the AI game master.
 *
 * When the player is stuck on a word for 10 seconds, the game screen
 * offers one hint. With a Gemini API key set, the hint comes from Gemini;
 * without one (or if Gemini fails), this local fallback runs instead —
 * no network, no key, no cost.
 *
 * The local hint never gives the word away: word count + first letter +
 * the deck as the category, plus the deck's action phrase when it has
 * one (e.g. "Act out the famous scene") — a nudge toward HOW to act
 * the word out, never the word itself.
 *
 * Pure functions — no React Native — so they run in node tests.
 */
import { HINT_MIN_INTERVAL_MS } from '../theme';
import { normalize } from './matcher';

/**
 * The offline hint: how many words, what the first one starts with, and
 * which deck the word comes from. `category` is the deck title.
 *
 * When the deck carries an `actionHint` — a short action-flavoured
 * phrase like "Act out the famous scene" — it is appended, so the
 * fallback leans on HOW to act the word out, the way the Gemini hint
 * does. The word count + first letter stay the backbone: the action
 * phrase is a nudge, never a giveaway.
 */
export function localHint(
  word: string,
  category?: string,
  actionHint?: string,
): string {
  const words = word.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.charAt(0).toUpperCase() ?? '?';
  const count = words.length;
  const parts = [
    count === 1 ? '1 word' : `${count} words`,
    `starts with ${first}`,
  ];
  if (category) parts.push(category);
  if (actionHint) parts.push(actionHint);
  return parts.join(' · ');
}

/**
 * Rate limit for Gemini hint requests: true when enough time has passed
 * since the last request. One hint per word is enforced by the game
 * screen; this is the backstop so hints can never spam the API.
 */
export function canRequestHint(
  lastRequestAt: number | null,
  now: number = Date.now(),
): boolean {
  return (
    lastRequestAt === null || now - lastRequestAt >= HINT_MIN_INTERVAL_MS
  );
}

/**
 * Did a Gemini hint leak the word (or part of it)? A hint that says the
 * word is not a hint — the game screen falls back to the local clue.
 * Single letters are ignored ("starts with A" is fine, "azonto" is not),
 * and word stems count too: "dance" in a clue for "Dancing" shares the
 * stem "danc" and gives it away. A false positive only costs a fancier
 * hint (the local fallback is always there), so erring toward "leak"
 * is the safe side.
 */
export function hintLeaksWord(hint: string, word: string): boolean {
  const hintTokens = normalize(hint)
    .split(' ')
    .filter((token) => token.length > 2);
  const wordTokens = normalize(word)
    .split(' ')
    .filter((token) => token.length > 2);
  for (const wordToken of wordTokens) {
    for (const hintToken of hintTokens) {
      if (hintToken === wordToken) return true;
      let shared = 0;
      while (
        shared < hintToken.length &&
        shared < wordToken.length &&
        hintToken[shared] === wordToken[shared]
      ) {
        shared++;
      }
      if (shared >= 4) return true;
    }
  }
  return false;
}
