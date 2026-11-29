/**
 * Daily streaks — with the FORGIVING rule.
 *
 * THE GRACE RULE (the whole point of this file): one missed day does
 * NOT kill a streak. The streak only breaks after TWO consecutive
 * missed days. In gaps, from the last day played to today:
 *
 * - gap 0 (same day) — already played today, streak unchanged;
 * - gap 1 (played yesterday) — streak + 1;
 * - gap 2 (one missed day in between) — streak + 1, the grace day;
 * - gap 3+ (two or more missed days) — streak resets to 1.
 *
 * So a 30-day streak survives one forgotten day, but not a forgotten
 * weekend. The rule needs no extra state — the last played date and
 * the count are enough — and it is stated the same way in the README
 * and docs/roadmap.md.
 *
 * Pure functions — no React Native — so they run in node tests
 * (see scripts/phase5-check.sh).
 */

/** Whole days between two YYYY-MM-DD keys (b - a). Month/year-safe. */
export function dayGap(fromKey: string, toKey: string): number {
  const parse = (key: string): number => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((parse(toKey) - parse(fromKey)) / msPerDay);
}

export type StreakState = {
  /** Current streak, in days. 0 means no streak yet. */
  streak: number;
  /** YYYY-MM-DD of the last day the daily word was played, or null. */
  lastPlayedDate: string | null;
};

/**
 * The streak after playing the daily word on `today` (YYYY-MM-DD).
 * Playing twice on the same day changes nothing — the second play is
 * for fun, not for the streak.
 */
export function nextStreak(
  current: StreakState,
  today: string,
): StreakState {
  const { streak, lastPlayedDate } = current;
  if (lastPlayedDate === null) {
    return { streak: 1, lastPlayedDate: today };
  }
  const gap = dayGap(lastPlayedDate, today);
  if (gap <= 0) {
    // Same day (or the clock went backwards) — already counted.
    return { streak, lastPlayedDate };
  }
  if (gap === 1 || gap === 2) {
    // Yesterday, or one missed day (the grace day) — streak lives.
    return { streak: streak + 1, lastPlayedDate: today };
  }
  // Two or more missed days — the streak is over, start again at 1.
  return { streak: 1, lastPlayedDate: today };
}

/** "3-day streak" — the plain label shown on the Home daily card. */
export function streakLabel(streak: number): string {
  if (streak <= 0) return '';
  return streak === 1 ? '1-day streak' : `${streak}-day streak`;
}
