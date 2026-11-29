/**
 * Word matching for Act Up.
 *
 * Normalizes speech and deck words (lowercase, strip punctuation, collapse
 * spaces) and then checks, forgivingly on purpose — a party game should
 * reward the guess, not the grammar.
 *
 * Diacritics are stripped before matching (NFD + strip combining marks),
 * so French "café" matches a spoken "cafe" and vice versa. Twi's
 * ɛ and ɔ are not diacritics — they are letters — so they are folded to
 * "e" and "o" by hand: "Ɔdɔ" matches a spoken "odo".
 */

/** Lowercase, strip accents/diacritics, fold Twi ɛ/ɔ, strip punctuation, collapse whitespace. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ɛ/g, 'e')
    .replace(/ɔ/g, 'o')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(text: string): string[] {
  const normalized = normalize(text);
  return normalized === '' ? [] : normalized.split(' ');
}

/**
 * Does the spoken text count as a guess of `word`?
 *
 * - The word/phrase appears as a contiguous run of spoken tokens
 *   ("he is dancing azonto" matches "Dancing Azonto").
 * - For multi-word phrases, all keywords present in any order also counts
 *   (covers the recognizer scrambling word order mid-sentence).
 * - Single words must match a whole spoken token, so "cat" does not match
 *   "caterpillar".
 */
export function matchesGuess(spoken: string, word: string): boolean {
  const spokenTokens = tokens(spoken);
  const wordTokens = tokens(word);
  if (spokenTokens.length === 0 || wordTokens.length === 0) return false;

  // Contiguous phrase match (also covers exact matches).
  for (let i = 0; i + wordTokens.length <= spokenTokens.length; i++) {
    let ok = true;
    for (let j = 0; j < wordTokens.length; j++) {
      if (spokenTokens[i + j] !== wordTokens[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }

  // Multi-word phrase: every keyword spoken, in any order.
  if (wordTokens.length > 1) {
    return wordTokens.every((token) => spokenTokens.includes(token));
  }

  return false;
}
