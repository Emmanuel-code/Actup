#!/usr/bin/env bash
# Phase 7 logic checks — weekly tournament, battle fairness, creator decks.
#
# The new Phase 7 logic is pure TypeScript, so it is checked here in node
# against the REAL src files: they are compiled to a temp dir (no native
# imports — tournament, battle, queue, creatorDecks are all plain
# TypeScript) and asserted with plain node. The word lists are read as JSON.
#
# Covers: the tournament week (Monday–Sunday, local date) and its
# deterministic deck rotation; the bracket thresholds (5 / 8 / 10) and
# advancement; the weekly total (best per stage) and the local
# leaderboard ranking; battle fairness — both teams get the identical
# word order from the same seed, and only the seed changes it; the
# battle winner rule (most correct, then fewest skipped, then a draw);
# creator-deck expiry (end of the limitedUntil day) and status labels;
# the tournament + creator-sample word lists (50 unique, family-friendly).
#
# Usage: bash scripts/phase7-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/tournament.ts" "$WORK/src/game/"
cp "$ROOT/src/game/battle.ts" "$WORK/src/game/"
cp "$ROOT/src/game/queue.ts" "$WORK/src/game/"
cp "$ROOT/src/game/creatorDecks.ts" "$WORK/src/game/"
cp "$ROOT/src/decks/tournament.json" "$WORK/tournament.json"
cp "$ROOT/src/decks/creator-sample.json" "$WORK/creator-sample.json"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  weekKey,
  mondayOfWeek,
  weekEndKey,
  weekRangeLabel,
  tournamentDeckIdForWeek,
  TOURNAMENT_DECK_ROTATION,
  ROUND_THRESHOLDS,
  thresholdFor,
  passesThreshold,
  nextStage,
  stageLabel,
  parseTournamentStage,
  weeklyTotal,
  rankWeeklyTotals,
} from './dist/game/tournament.js';
import {
  seededShuffle,
  buildBattleQueue,
  newBattleSeed,
  decideBattleWinner,
  battleWinnerLabel,
} from './dist/game/battle.js';
import {
  creatorLabel,
  limitedLabel,
  formatLimitedDate,
  isCreatorDeckExpired,
  creatorDeckStatus,
} from './dist/game/creatorDecks.js';

const tournamentWords = JSON.parse(readFileSync('./tournament.json', 'utf8'));
const creatorWords = JSON.parse(readFileSync('./creator-sample.json', 'utf8'));

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

// --- The tournament week: Monday–Sunday, local date ---
assert.equal(weekKey(new Date(2026, 10, 30)), '2026-11-30');
ok('a Monday is its own week key');
assert.equal(weekKey(new Date(2026, 10, 29)), '2026-11-23');
ok('Sunday 29 Nov belongs to the week starting Mon 23 Nov');
assert.equal(weekKey(new Date(2026, 11, 6)), '2026-11-30');
ok('Sunday 6 Dec belongs to the week starting Mon 30 Nov');
assert.equal(weekKey(new Date(2027, 0, 1)), '2026-12-28');
ok('Friday 1 Jan 2027 belongs to the week starting Mon 28 Dec 2026');
assert.equal(weekKey(new Date(2026, 10, 30)), weekKey(new Date(2026, 11, 5)));
ok('Monday–Saturday of one week share one key');
assert.notEqual(weekKey(new Date(2026, 11, 6)), weekKey(new Date(2026, 11, 7)));
ok('Sunday and the next Monday are different weeks');
assert.equal(mondayOfWeek(new Date(2026, 11, 3)).getDay(), 1);
ok('mondayOfWeek lands on a Monday');
assert.equal(weekEndKey('2026-11-30'), '2026-12-06');
ok('the week starting 30 Nov ends Sun 6 Dec');
assert.equal(weekRangeLabel('2026-11-30'), '30 Nov – 6 Dec');
ok('week range label reads "30 Nov – 6 Dec"');

// --- Deck rotation: deterministic from the week, every deck in turn ---
const decks = new Set();
for (let week = 0; week < 12; week++) {
  const monday = new Date(2026, 10, 30 + week * 7);
  const key = weekKey(monday);
  const deck = tournamentDeckIdForWeek(key);
  assert.ok(TOURNAMENT_DECK_ROTATION.includes(deck), `${deck} is in the rotation`);
  assert.equal(tournamentDeckIdForWeek(key), deck, 'same week = same deck');
  decks.add(deck);
}
assert.deepEqual([...decks].sort(), [...TOURNAMENT_DECK_ROTATION].sort());
ok('12 consecutive weeks rotate through every deck, deterministically');
assert.ok(decks.has('tournament'));
ok('the tournament-only deck comes up in the rotation');

// --- Bracket thresholds: 5 / 8 / 10, rising each round ---
assert.deepEqual(ROUND_THRESHOLDS, { quarter: 5, semi: 8, final: 10 });
ok('thresholds are quarter 5, semi 8, final 10 — rising each round');
assert.equal(thresholdFor('quarter'), 5);
assert.equal(thresholdFor('semi'), 8);
assert.equal(thresholdFor('final'), 10);
ok('thresholdFor reads each stage');
assert.equal(passesThreshold(4, 'quarter'), false);
assert.equal(passesThreshold(5, 'quarter'), true);
ok('4 fails the quarter-final, 5 clears it');
assert.equal(passesThreshold(7, 'semi'), false);
assert.equal(passesThreshold(8, 'semi'), true);
ok('7 fails the semi-final, 8 clears it');
assert.equal(passesThreshold(9, 'final'), false);
assert.equal(passesThreshold(10, 'final'), true);
ok('9 fails the final, 10 wins it');
assert.equal(nextStage('quarter'), 'semi');
assert.equal(nextStage('semi'), 'final');
assert.equal(nextStage('final'), 'champion');
ok('advancement runs quarter → semi → final → champion');
assert.equal(stageLabel('quarter'), 'Quarter-final');
assert.equal(stageLabel('semi'), 'Semi-final');
assert.equal(stageLabel('final'), 'Final');
assert.equal(stageLabel('champion'), 'Champion');
ok('stage labels read right');
assert.equal(parseTournamentStage('semi'), 'semi');
assert.equal(parseTournamentStage('nope'), null);
assert.equal(parseTournamentStage(undefined), null);
ok('only quarter/semi/final parse as a stage');

// --- Weekly total: best score per stage, summed ---
assert.equal(weeklyTotal({}), 0);
ok('a week with no rounds totals 0');
assert.equal(weeklyTotal({ quarter: 7, semi: 9, final: 12 }), 28);
ok('weekly total sums the best per stage');
assert.equal(weeklyTotal({ quarter: 7 }), 7);
ok('a partial week totals only the stages played');

// --- Local leaderboard: highest total first, ties to the earliest week ---
assert.deepEqual(
  rankWeeklyTotals([
    { weekKey: '2026-11-23', total: 20, champion: false },
    { weekKey: '2026-11-30', total: 28, champion: true },
    { weekKey: '2026-12-07', total: 20, champion: false },
  ]).map((e) => e.weekKey),
  ['2026-11-30', '2026-11-23', '2026-12-07'],
);
ok('local board ranks highest first, ties break by earliest week');

// --- Battle fairness: same seed, identical order; different seed, different ---
const words = Array.from({ length: 50 }, (_, i) => `Word ${i + 1}`);
const queueA = buildBattleQueue(words, 'battle-seed-1');
const queueA2 = buildBattleQueue(words, 'battle-seed-1');
assert.deepEqual(queueA, queueA2);
ok('the same seed gives both teams the identical word order');
assert.deepEqual([...queueA].sort(), [...words].sort());
ok('the battle queue is a permutation — every word once, none missing');
assert.deepEqual(words, Array.from({ length: 50 }, (_, i) => `Word ${i + 1}`));
ok('the seeded shuffle never mutates the input list');
assert.notDeepEqual(buildBattleQueue(words, 'battle-seed-1'), buildBattleQueue(words, 'battle-seed-2'));
ok('a different seed gives a different order');
assert.deepEqual(buildBattleQueue([], 'any-seed'), []);
ok('an empty word list gives an empty battle queue');
assert.deepEqual(seededShuffle(['a', 'b', 'c'], 's'), seededShuffle(['a', 'b', 'c'], 's'));
ok('seededShuffle itself is deterministic');
assert.notEqual(newBattleSeed(), newBattleSeed());
ok('fresh battle seeds differ from each other');

// --- Battle winner: most correct, then fewest skipped, then a draw ---
assert.equal(decideBattleWinner({ correct: 9, skipped: 2 }, { correct: 7, skipped: 1 }), 'A');
ok('more correct words wins, whatever the skips');
assert.equal(decideBattleWinner({ correct: 7, skipped: 1 }, { correct: 9, skipped: 2 }), 'B');
ok('the other side wins when it guesses more');
assert.equal(decideBattleWinner({ correct: 8, skipped: 1 }, { correct: 8, skipped: 4 }), 'A');
ok('a tie on correct goes to the team that skipped fewer');
assert.equal(decideBattleWinner({ correct: 8, skipped: 4 }, { correct: 8, skipped: 1 }), 'B');
ok('the tie-break works the other way too');
assert.equal(decideBattleWinner({ correct: 8, skipped: 2 }, { correct: 8, skipped: 2 }), 'draw');
ok('equal on correct and skipped is a draw');
assert.equal(battleWinnerLabel('A', 'Red', 'Blue'), 'Red wins!');
assert.equal(battleWinnerLabel('B', 'Red', 'Blue'), 'Blue wins!');
assert.equal(battleWinnerLabel('draw', 'Red', 'Blue'), "It's a draw!");
ok('winner labels name the winning team, or call the draw');

// --- Creator decks: labels, expiry at end of the limitedUntil day ---
assert.equal(creatorLabel({ name: 'Sample Creator' }), 'Creator Deck · Sample Creator');
ok('creator label reads "Creator Deck · Sample Creator"');
assert.equal(
  creatorLabel({ name: 'Sample Creator', handle: '@sample' }),
  'Creator Deck · Sample Creator (@sample)',
);
ok('a handle is shown when one is set');
assert.equal(formatLimitedDate('2027-12-31'), '31 Dec 2027');
ok('limited date formats as "31 Dec 2027"');
assert.equal(limitedLabel('2027-12-31'), 'Limited time · until 31 Dec 2027');
ok('limited label reads with the end date');
assert.equal(limitedLabel(undefined), '');
ok('no limited date means no label');
assert.equal(isCreatorDeckExpired({ limitedUntil: '2027-12-31' }, new Date(2027, 11, 31, 12, 0)), false);
ok('a deck is still live at noon on its last day');
assert.equal(isCreatorDeckExpired({ limitedUntil: '2027-12-31' }, new Date(2028, 0, 1, 0, 0)), true);
ok('a deck is expired the day after its window ends');
assert.equal(isCreatorDeckExpired({}, new Date()), false);
ok('a deck with no limited date never expires');
assert.equal(isCreatorDeckExpired({ limitedUntil: 'not-a-date' }, new Date()), false);
ok('a garbage limited date never counts as expired');
assert.equal(creatorDeckStatus({ creator: { name: 'Sample Creator' }, limitedUntil: '2027-12-31' }, false, new Date(2027, 5, 1)), 'limited');
ok('a limited deck inside its window is "limited"');
assert.equal(creatorDeckStatus({ creator: { name: 'Sample Creator' }, limitedUntil: '2026-01-01' }, true, new Date(2027, 5, 1)), 'expired-owned');
ok('an expired deck you own is "expired-owned" — still playable');
assert.equal(creatorDeckStatus({ creator: { name: 'Sample Creator' }, limitedUntil: '2026-01-01' }, false, new Date(2027, 5, 1)), 'expired');
ok('an expired deck you never owned is "expired" — not buyable');
assert.equal(creatorDeckStatus({}, false), 'available');
ok('a plain deck with no creator fields is "available"');

// --- Word lists: tournament + creator-sample (50 unique, family-friendly) ---
const checkList = (list, size, name) => {
  assert.equal(list.length, size, `${name} has ${size} words`);
  assert.equal(new Set(list).size, size, `${name} words are all unique`);
  for (const word of list) {
    assert.ok(typeof word === 'string' && word.trim().length > 0, `${name}: no blank words`);
    assert.ok(word.length <= 60, `${name}: "${word}" is short`);
  }
};
checkList(tournamentWords, 50, 'Tournament deck');
ok('tournament deck has exactly 50 unique words');
checkList(creatorWords, 50, 'Creator sample deck');
ok('creator sample deck has exactly 50 unique words');
const banned = ['sex', 'kill', 'gun', 'blood', 'drunk', 'nude'];
for (const list of [tournamentWords, creatorWords]) {
  for (const word of list) {
    const lower = word.toLowerCase();
    for (const bad of banned) assert.ok(!lower.includes(bad), `${word} must not contain "${bad}"`);
  }
}
ok('both Phase 7 word lists are family-friendly');

console.log(`${n} phase 7 checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/tournament.ts src/game/battle.ts src/game/queue.ts src/game/creatorDecks.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)
