/** FNV-1a hash — turns an arbitrary seed string into a stable number. */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 — a tiny deterministic PRNG. Same seed → same sequence,
 * on every phone, every time.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A seeded Fisher–Yates shuffle — returns a new array, the input is
 * untouched. The same seed + the same words always give the same order;
 * a different seed gives a different order.
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const arr = [...items];
  const random = mulberry32(hashSeed(seed));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * The battle queue (Phase 7): the deck's words in seeded order. Both
 * teams call this with the same seed and get the identical list — that
 * is the fairness guarantee. No freshness hold-backs here: the queue
 * must be identical for both teams, and the deck history must not
 * tilt it.
 */
export function buildBattleQueue(
  words: readonly string[],
  seed: string,
): string[] {
  return seededShuffle(words, seed);
}

export function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * A shuffled word queue for one round.
 * No repeats within a single pass through the deck; if a round outlasts
 * the deck, the caller reshuffles for a fresh pass.
 */
export function buildQueue(words: readonly string[]): string[] {
  return shuffle(words);
}

/**
 * A fresh queue — the one rounds actually use.
 *
 * 1. Words seen in the last few rounds are held back: fresh words come
 *    first (shuffled), held-back words only after them, so a deck never
 *    feels like the same deck twice in a row.
 * 2. The order is shuffled differently every round, and never repeats the
 *    previous round's exact order — nor starts on its first word.
 */
export function buildFreshQueue(
  words: readonly string[],
  heldBack: ReadonlySet<string>,
  previousOrder: readonly string[] = [],
): string[] {
  const fresh = words.filter((word) => !heldBack.has(word));
  const held = words.filter((word) => heldBack.has(word));
  let queue = [...shuffle(fresh), ...shuffle(held)];

  const sameOrder =
    previousOrder.length === queue.length &&
    previousOrder.every((word, i) => word === queue[i]);
  if (sameOrder) {
    queue = [...shuffle(fresh), ...shuffle(held)];
  }

  if (
    queue.length > 1 &&
    previousOrder.length > 0 &&
    queue[0] === previousOrder[0]
  ) {
    [queue[0], queue[1]] = [queue[1], queue[0]];
  }

  return queue;
}
