/**
 * Battle mode — two teams head-to-head on the SAME words (Phase 7).
 *
 * Pass-and-play on one phone: Team A plays a round, then Team B plays
 * the identical word list in the identical order. Fairness is the whole
 * point, so the queue is a SEEDED shuffle — the same seed always
 * produces the same order, and both teams get it. The seeded queue
 * lives in queue.ts (buildBattleQueue) and is re-exported here; no
 * random queue per team, no freshness hold-backs.
 *
 * Pure functions — no React Native — so they run in node tests
 * (see scripts/phase7-check.sh).
 */
export { buildBattleQueue, seededShuffle, hashSeed } from './queue';

/** Which side of the battle. */
export type BattleTeam = 'A' | 'B';

/** One team's finished round. */
export type BattleTeamResult = {
  /** Words guessed correctly. */
  correct: number;
  /** Words skipped. */
  skipped: number;
};

/** A fresh battle seed — unique per battle, shared by both teams. */
export function newBattleSeed(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

/**
 * Who won the battle. Most correct words wins; a tie on correct goes
 * to the team that skipped fewer words (they got further through the
 * list); a tie on both is a draw. Both rounds are the same fixed 60
 * seconds, so elapsed time cannot separate the teams — correct, then
 * skipped, is the whole tie-break, stated here and on the results view.
 */
export function decideBattleWinner(
  teamA: BattleTeamResult,
  teamB: BattleTeamResult,
): BattleTeam | 'draw' {
  if (teamA.correct !== teamB.correct) {
    return teamA.correct > teamB.correct ? 'A' : 'B';
  }
  if (teamA.skipped !== teamB.skipped) {
    return teamA.skipped < teamB.skipped ? 'A' : 'B';
  }
  return 'draw';
}

/** Plain label for a battle outcome, for the results view. */
export function battleWinnerLabel(
  winner: BattleTeam | 'draw',
  teamAName: string,
  teamBName: string,
): string {
  if (winner === 'A') return `${teamAName} wins!`;
  if (winner === 'B') return `${teamBName} wins!`;
  return "It's a draw!";
}
