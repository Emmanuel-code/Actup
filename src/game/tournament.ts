/**
 * The weekly tournament — async bracket, on-device (Phase 7).
 *
 * NO backend, NO real opponents, NO global leaderboard in this phase:
 * the bracket is played alone, one round per stage, against a score
 * threshold. The weekly score goes on a LOCAL leaderboard — this phone
 * only, labelled as such in the UI. The live version (real opponents,
 * real global board) is a design doc, not a build:
 * docs/live-tournaments-design.md.
 *
 * The week runs Monday–Sunday on the LOCAL date (same cadence as the
 * seasons design in docs/remote-play-live-seasons-design.md §2.2).
 * The tournament deck rotates deterministically from the week, so every
 * phone on the same week plays the same deck — the async bracket is
 * fair without a server.
 *
 * Pure functions — no React Native — so they run in node tests
 * (see scripts/phase7-check.sh).
 */

/** Bracket stages, in play order. */
export type TournamentStage = 'quarter' | 'semi' | 'final';

export const TOURNAMENT_STAGES: TournamentStage[] = [
  'quarter',
  'semi',
  'final',
];

/**
 * Words guessed in 60 seconds needed to advance past each stage.
 * Rises each round — the final is the hardest. Stated in the UI and
 * here, so the player always knows the bar before they play.
 */
export const ROUND_THRESHOLDS: Record<TournamentStage, number> = {
  quarter: 5,
  semi: 8,
  final: 10,
};

/**
 * Decks the weekly tournament rotates through, in order. The last one
 * is the tournament-only deck (src/decks/tournament.json) — it is not
 * a store deck and is only playable through the tournament.
 */
export const TOURNAMENT_DECK_ROTATION: string[] = [
  'everyday',
  'ghana',
  'nigeria',
  'movies',
  'nineties',
  'tournament',
];

/** Local date as YYYY-MM-DD. Local, not UTC: the week is the player's week. */
export function dateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** The Monday of the week `date` falls in (local date). */
export function mondayOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay(): Sunday 0 … Saturday 6. Monday is the week's start.
  const offsetToMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - offsetToMonday);
  return monday;
}

/**
 * This week's key: the YYYY-MM-DD of its Monday. Monday–Sunday share
 * one key, so the tournament deck, the stage progress and the local
 * leaderboard all reset together on Monday.
 */
export function weekKey(date: Date = new Date()): string {
  return dateKey(mondayOfWeek(date));
}

/** The Sunday (last day) of the week starting on `mondayKey`. */
export function weekEndKey(mondayKey: string): string {
  const [y, m, d] = mondayKey.split('-').map(Number);
  const sunday = new Date(y, m - 1, d + 6);
  return dateKey(sunday);
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** Short day + month, e.g. "30 Nov". */
export function formatDayMonth(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "30 Nov – 6 Dec": the week range shown on the Events screen. */
export function weekRangeLabel(mondayKey: string): string {
  const [y, m, d] = mondayKey.split('-').map(Number);
  const monday = new Date(y, m - 1, d);
  const sunday = new Date(y, m - 1, d + 6);
  return `${formatDayMonth(monday)} – ${formatDayMonth(sunday)}`;
}

/**
 * The tournament deck for a week. Deterministic from the week key:
 * weeks count forward from the epoch Monday and rotate through
 * TOURNAMENT_DECK_ROTATION, so the same week always picks the same
 * deck on every phone.
 */
export function tournamentDeckIdForWeek(mondayKey: string): string {
  const [y, m, d] = mondayKey.split('-').map(Number);
  const monday = new Date(y, m - 1, d);
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weekIndex = Math.floor(monday.getTime() / weekMs);
  const index =
    ((weekIndex % TOURNAMENT_DECK_ROTATION.length) +
      TOURNAMENT_DECK_ROTATION.length) %
    TOURNAMENT_DECK_ROTATION.length;
  return TOURNAMENT_DECK_ROTATION[index];
}

/** The score needed to advance past `stage`. */
export function thresholdFor(stage: TournamentStage): number {
  return ROUND_THRESHOLDS[stage];
}

/** True when `score` clears the bar for `stage`. */
export function passesThreshold(
  score: number,
  stage: TournamentStage,
): boolean {
  return score >= ROUND_THRESHOLDS[stage];
}

/** The stage after `stage` — or 'champion' once the final is won. */
export function nextStage(
  stage: TournamentStage,
): TournamentStage | 'champion' {
  if (stage === 'quarter') return 'semi';
  if (stage === 'semi') return 'final';
  return 'champion';
}

/** Plain label for a stage, e.g. "Quarter-final". */
export function stageLabel(stage: TournamentStage | 'champion'): string {
  if (stage === 'quarter') return 'Quarter-final';
  if (stage === 'semi') return 'Semi-final';
  if (stage === 'final') return 'Final';
  return 'Champion';
}

/** Parse a route param into a stage; null when it is not a stage. */
export function parseTournamentStage(
  value: string | undefined,
): TournamentStage | null {
  if (value === 'quarter' || value === 'semi' || value === 'final') {
    return value;
  }
  return null;
}

/**
 * A week's tournament total: the sum of the player's BEST score at
 * each stage. Best-per-stage, not every attempt — replaying a stage
 * you already cleared can only improve the total, never farm it by
 * volume (same shape as the seasons design's best-3 rule).
 */
export function weeklyTotal(
  bestByStage: Partial<Record<TournamentStage, number>>,
): number {
  return TOURNAMENT_STAGES.reduce(
    (total, stage) => total + (bestByStage[stage] ?? 0),
    0,
  );
}

export type WeeklyLeaderboardEntry = {
  weekKey: string;
  total: number;
  champion: boolean;
};

/**
 * Rank weekly totals for the LOCAL leaderboard (this phone only):
 * highest total first; ties break by earliest week, so the first
 * player to reach a total keeps the higher spot.
 */
export function rankWeeklyTotals(
  entries: WeeklyLeaderboardEntry[],
): WeeklyLeaderboardEntry[] {
  return [...entries].sort(
    (a, b) => b.total - a.total || a.weekKey.localeCompare(b.weekKey),
  );
}
