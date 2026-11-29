/**
 * Near-miss detection for the AI game master.
 *
 * When a spoken guess does NOT match the current word but is close, the
 * game screen fires a brief "So close!" pulse (flash + light haptic).
 * This reuses the matcher: a guess that matches is never a near miss,
 * and the closeness rules mirror how the matcher is forgiving.
 *
 * - Single words: a spoken token within a small edit distance of the word.
 * - Multi-word phrases: shares at least one keyword with the phrase, or a
 *   spoken token within a small edit distance of one keyword.
 *
 * Pure functions — no React Native, no mic — so they run in node tests.
 */
import { matchesGuess, normalize } from './matcher';

/** Classic Levenshtein edit distance between two normalized tokens. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = curr;
  }
  return prev[b.length];
}

/**
 * How far off a token may be and still count as "close". Short words get
 * a tighter budget — one wrong letter in a 3-letter word is a different
 * word, while two in a long one is usually the recognizer mishearing.
 */
export function maxNearDistance(wordLength: number): number {
  return wordLength <= 3 ? 1 : 2;
}

function tokens(text: string): string[] {
  const normalized = normalize(text);
  return normalized === '' ? [] : normalized.split(' ');
}

/**
 * Is `spoken` a near miss for `word` — close enough to encourage, not
 * close enough to count? Returns false for exact matches (those
 * celebrate) and for unrelated guesses.
 */
export function isNearMiss(spoken: string, word: string): boolean {
  if (matchesGuess(spoken, word)) return false;
  const spokenTokens = tokens(spoken);
  const wordTokens = tokens(word);
  if (spokenTokens.length === 0 || wordTokens.length === 0) return false;

  // Multi-word phrase: sharing a keyword is close ("dancing" for
  // "Dancing Azonto" — the friends are on the right track).
  if (wordTokens.length > 1) {
    if (wordTokens.some((token) => spokenTokens.includes(token))) return true;
  }

  // Any spoken token within edit distance of any target token.
  for (const spokenToken of spokenTokens) {
    for (const wordToken of wordTokens) {
      if (
        editDistance(spokenToken, wordToken) <= maxNearDistance(wordToken.length)
      ) {
        return true;
      }
    }
  }
  return false;
}
