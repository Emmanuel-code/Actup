#!/usr/bin/env bash
# Hint refinement logic checks.
#
# The Gemini hint prompt and the offline fallback are pure logic, so they
# are checked here in node against the REAL src files: they are compiled
# to a temp dir (no native imports — theme, matcher, hints, gemini are
# all plain TypeScript) and asserted with plain node.
#
# Covers the action-description refinement (29 Nov 2026): the Gemini
# prompt must ask for an ACTION DESCRIPTION ("You shake it to the
# music"), never a definition or the word itself; the offline fallback
# must keep its word-count + first-letter backbone and append the
# deck's action phrase only when the deck carries one; leak
# protection must still catch the word and its stems.
#
# Usage: bash scripts/hints-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game" "$WORK/src/ai"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/matcher.ts" "$WORK/src/game/"
cp "$ROOT/src/game/hints.ts" "$WORK/src/game/"
cp "$ROOT/src/ai/gemini.ts" "$WORK/src/ai/"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { buildHintPrompt } from './dist/ai/gemini.js';
import { localHint, hintLeaksWord, canRequestHint } from './dist/game/hints.js';

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

// --- Gemini prompt: action-description-first ---
const prompt = buildHintPrompt('Azonto');
assert.match(prompt, /action description/i);
ok('prompt asks for an action description');
assert.match(prompt, /WHAT TO DO/i);
ok('prompt tells friends what to do');
assert.match(prompt, /starting with "You"/);
ok('prompt requires the "You…" shape');
assert.match(prompt, /never give a definition or a synonym/i);
ok('prompt forbids definitions and synonyms');
assert.match(prompt, /Do NOT say the word/i);
ok('prompt forbids saying the word');
assert.match(prompt, /Reply with ONLY the action description/i);
ok('prompt wants only the action description back');
assert.doesNotMatch(prompt, /actable clue/i);
ok('old "actable clue" wording is gone');

// --- Offline fallback: backbone kept, action phrase appended ---
assert.equal(localHint('Azonto', 'Ghana Edition'), '1 word · starts with A · Ghana Edition');
ok('backbone unchanged without an action phrase');
assert.equal(
  localHint('Dancing Queen', 'Ghana Edition', 'Act it the Ghanaian way — dance it, mime it, show it'),
  '2 words · starts with D · Ghana Edition · Act it the Ghanaian way — dance it, mime it, show it',
);
ok('action phrase appended after the backbone');
assert.equal(localHint('Fufu'), '1 word · starts with F');
ok('works with no category and no action phrase');
assert.doesNotMatch(localHint('Fufu', 'Ghana Edition'), /undefined/);
ok('no "undefined" leaks into the hint');

// --- Leak protection still catches the word and its stems ---
assert.equal(hintLeaksWord('You shake it to the music', 'Azonto'), false);
ok('a clean action description passes the leak check');
assert.equal(hintLeaksWord('You dance the azonto', 'Azonto'), true);
ok('leak check catches the word in a hint');
assert.equal(hintLeaksWord('You do the dancing move', 'Dancing'), true);
ok('leak check catches the word stem');
assert.equal(hintLeaksWord('You wear it on your head', 'Hat'), false);
ok('a clean hint for a short word passes');

// --- Rate limit unchanged ---
assert.equal(canRequestHint(null), true);
ok('first hint is always allowed');
assert.equal(canRequestHint(Date.now() - 1000), false);
ok('a hint one second after the last is blocked');
assert.equal(canRequestHint(Date.now() - 9000), true);
ok('a hint after the interval is allowed');

console.log(`${n} hint checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/matcher.ts src/game/hints.ts src/ai/gemini.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)
