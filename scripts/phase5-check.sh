#!/usr/bin/env bash
# Phase 5 logic checks — daily word, streaks (grace rule), kids list, solo clue.
#
# The new Phase 5 logic is pure TypeScript, so it is checked here in node
# against the REAL src files: they are compiled to a temp dir (no native
# imports — dailyWord, streak, matcher, hints, gemini are all plain
# TypeScript) and asserted with plain node. The kids word list is read
# as JSON and checked for size, uniqueness, and cleanliness.
#
# Covers (29 Nov 2026): the daily word is deterministic from the date
# (same date = same word for every player, no server); the streak
# survives ONE missed day and only breaks after TWO consecutive missed
# days; the kids list is 50 unique, clearly child-safe words; the solo
# clue falls back to the local hint offline and never leaks the word.
#
# Usage: bash scripts/phase5-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game" "$WORK/src/ai"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/matcher.ts" "$WORK/src/game/"
cp "$ROOT/src/game/hints.ts" "$WORK/src/game/"
cp "$ROOT/src/game/dailyWord.ts" "$WORK/src/game/"
cp "$ROOT/src/game/streak.ts" "$WORK/src/game/"
cp "$ROOT/src/ai/gemini.ts" "$WORK/src/ai/"
cp "$ROOT/src/decks/everyday.json" "$WORK/everyday.json"
cp "$ROOT/src/decks/kids.json" "$WORK/kids.json"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dateKey, dailyWordForDate, hashString } from './dist/game/dailyWord.js';
import { dayGap, nextStreak, streakLabel } from './dist/game/streak.js';
import { localHint, hintLeaksWord } from './dist/game/hints.js';
import { buildHintPrompt } from './dist/ai/gemini.js';

const everyday = JSON.parse(readFileSync('./everyday.json', 'utf8'));
const kids = JSON.parse(readFileSync('./kids.json', 'utf8'));

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

// --- Daily word: deterministic from the date, offline ---
assert.equal(dateKey(new Date(2026, 10, 29)), '2026-11-29');
ok('dateKey formats the local date as YYYY-MM-DD');
assert.equal(hashString('2026-11-29'), hashString('2026-11-29'));
ok('date hash is deterministic');
assert.equal(
  dailyWordForDate(everyday, '2026-11-29'),
  dailyWordForDate(everyday, '2026-11-29'),
);
ok('same date = same word');
assert.ok(everyday.includes(dailyWordForDate(everyday, '2026-11-29')));
ok('daily word comes from the Everyday deck');
const monthOfWords = [];
for (let day = 1; day <= 30; day++) {
  const key = `2026-12-${String(day).padStart(2, '0')}`;
  const word = dailyWordForDate(everyday, key);
  assert.ok(everyday.includes(word), `${key} picks a deck word`);
  monthOfWords.push(word);
}
assert.ok(new Set(monthOfWords).size >= 10, 'a month of daily words varies');
ok('30 consecutive days give varied words, all from the deck');
assert.notEqual(
  dailyWordForDate(everyday, '2026-11-29'),
  dailyWordForDate(everyday, '2026-11-30'),
);
ok('neighbouring dates give different words');
assert.equal(
  dailyWordForDate(kids, '2026-11-29'),
  dailyWordForDate(kids, '2026-11-29'),
);
ok('daily word is deterministic from the kids list too');
assert.throws(() => dailyWordForDate([], '2026-11-29'), /non-empty/);
ok('empty word list is rejected, not silently wordless');

// --- Streaks: one missed day forgiven, two missed days break it ---
assert.equal(dayGap('2026-11-29', '2026-11-30'), 1);
ok('gap of one day across neighbouring dates');
assert.equal(dayGap('2026-11-30', '2026-12-01'), 1);
ok('gap works across a month boundary');
assert.equal(dayGap('2026-12-31', '2027-01-01'), 1);
ok('gap works across a year boundary');
assert.deepEqual(
  nextStreak({ streak: 0, lastPlayedDate: null }, '2026-11-29'),
  { streak: 1, lastPlayedDate: '2026-11-29' },
);
ok('first daily play starts a 1-day streak');
assert.deepEqual(
  nextStreak({ streak: 3, lastPlayedDate: '2026-11-28' }, '2026-11-29'),
  { streak: 4, lastPlayedDate: '2026-11-29' },
);
ok('playing the next day grows the streak');
assert.deepEqual(
  nextStreak({ streak: 3, lastPlayedDate: '2026-11-29' }, '2026-11-29'),
  { streak: 3, lastPlayedDate: '2026-11-29' },
);
ok('playing twice on the same day changes nothing');
assert.deepEqual(
  nextStreak({ streak: 7, lastPlayedDate: '2026-11-27' }, '2026-11-29'),
  { streak: 8, lastPlayedDate: '2026-11-29' },
);
ok('GRACE RULE: one missed day does not break the streak');
assert.deepEqual(
  nextStreak({ streak: 30, lastPlayedDate: '2026-11-26' }, '2026-11-29'),
  { streak: 1, lastPlayedDate: '2026-11-29' },
);
ok('two consecutive missed days reset the streak to 1');
assert.deepEqual(
  nextStreak({ streak: 5, lastPlayedDate: '2026-11-20' }, '2026-11-29'),
  { streak: 1, lastPlayedDate: '2026-11-29' },
);
ok('a long absence also resets the streak');
assert.equal(streakLabel(0), '');
ok('no streak shows no label');
assert.equal(streakLabel(1), '1-day streak');
ok('1-day streak label');
assert.equal(streakLabel(3), '3-day streak');
ok('3-day streak label');

// --- Kids list: 50 unique, clearly child-safe words ---
assert.equal(kids.length, 50);
ok('kids list has exactly 50 words');
assert.equal(new Set(kids).size, 50);
ok('kids words are all unique');
const banned = ['wine', 'beer', 'alcohol', 'sex', 'kill', 'gun', 'blood', 'drunk', 'nude', 'swear', 'hell', 'damn', 'cigarette', 'weed'];
for (const word of kids) {
  assert.match(word, /^[A-Za-z][A-Za-z ]*$/, `${word} is plain letters`);
  assert.ok(word.split(' ').length <= 3, `${word} is short`);
  const lower = word.toLowerCase();
  for (const bad of banned) {
    assert.ok(!lower.includes(bad), `${word} must not contain "${bad}"`);
  }
}
ok('every kids word is short, plain, and free of banned words');

// --- Solo clue: local fallback offline, never leaks the word ---
assert.match(buildHintPrompt('Lion'), /action description/i);
ok('solo Gemini clue prompt asks for an action description');
const fallback = localHint('Dancing Azonto', 'Everyday', 'Act it out with your body');
assert.equal(hintLeaksWord(fallback, 'Dancing Azonto'), false);
ok('solo offline clue never leaks the word');
assert.equal(localHint('Lion', 'Everyday'), '1 word · starts with L · Everyday');
ok('solo offline clue is word count + first letter + deck');

console.log(`${n} phase 5 checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/matcher.ts src/game/hints.ts src/game/dailyWord.ts \
  src/game/streak.ts src/ai/gemini.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)
