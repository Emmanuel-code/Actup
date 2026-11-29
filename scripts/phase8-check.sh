#!/usr/bin/env bash
# Phase 8 logic checks — B2B team-building packs + TV / cast mode.
#
# The new Phase 8 logic is pure TypeScript, so it is checked here in node
# against the REAL src files: they are compiled to a temp dir (no native
# imports — tvSession, teamPacks and queue are all plain TypeScript) and
# asserted with plain node. The word lists are read as JSON. Registry /
# README / screen wiring is checked with grep (the registry pulls in
# Zustand stores, so it cannot compile in plain node).
#
# Covers: TV session codes (encode/decode round-trips at every round
# length, the same code rebuilding the identical word queue on both
# devices, tampered codes rejected); the seeded TV queue (permutation,
# deterministic, input never mutated); team-pack labels; the three
# team-pack word lists (50 unique, short, family-friendly each, no word
# shared between packs); and the wiring (product ids in the registry +
# README flip checklist, the TV button on the deck screen, the Team
# Packs section in the Store, the no-live-sync line on the TV screen).
#
# Usage: bash scripts/phase8-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/tvSession.ts" "$WORK/src/game/"
cp "$ROOT/src/game/teamPacks.ts" "$WORK/src/game/"
cp "$ROOT/src/game/queue.ts" "$WORK/src/game/"
cp "$ROOT/src/decks/teampack-school.json" "$WORK/teampack-school.json"
cp "$ROOT/src/decks/teampack-church.json" "$WORK/teampack-church.json"
cp "$ROOT/src/decks/teampack-company.json" "$WORK/teampack-company.json"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  TV_SESSION_CODE_PREFIX,
  TV_ROUND_LENGTHS,
  newTvSeed,
  validateTvSession,
  encodeTvSessionCode,
  decodeTvSessionCode,
  buildTvQueue,
  buildTvShareText,
} from './dist/game/tvSession.js';
import {
  teamPackAudienceLabel,
  isTeamPack,
  teamPackLabel,
} from './dist/game/teamPacks.js';

const schoolWords = JSON.parse(readFileSync('./teampack-school.json', 'utf8'));
const churchWords = JSON.parse(readFileSync('./teampack-church.json', 'utf8'));
const companyWords = JSON.parse(readFileSync('./teampack-company.json', 'utf8'));

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

/** Craft a code body by hand (Buffer exists in node, not in Hermes). */
const craftCode = (obj) =>
  TV_SESSION_CODE_PREFIX +
  Buffer.from(JSON.stringify(obj)).toString('base64url');

// --- Team-pack labels ---
assert.equal(teamPackAudienceLabel('school'), 'School');
assert.equal(teamPackAudienceLabel('church'), 'Church');
assert.equal(teamPackAudienceLabel('company'), 'Company');
assert.equal(teamPackAudienceLabel('general'), 'General');
ok('team-pack audience labels read School / Church / Company / General');
assert.equal(isTeamPack({ teamPack: { audience: 'school', eventFriendly: true } }), true);
assert.equal(isTeamPack({}), false);
assert.equal(isTeamPack({ teamPack: undefined }), false);
ok('isTeamPack is true only for decks carrying a teamPack marker');
assert.equal(teamPackLabel({ teamPack: { audience: 'school', eventFriendly: true } }), 'Team Pack · School');
assert.equal(teamPackLabel({ teamPack: { audience: 'church', eventFriendly: true } }), 'Team Pack · Church');
assert.equal(teamPackLabel({ teamPack: { audience: 'company', eventFriendly: true } }), 'Team Pack · Company');
ok('team-pack labels read "Team Pack · School / Church / Company"');
assert.equal(teamPackLabel({}), '');
ok('an ordinary deck has no team-pack label');

// --- TV session codes: round-trips at every round length ---
const code30 = encodeTvSessionCode({ deckId: 'everyday', seed: 'seed-1', roundSeconds: 30 });
assert.ok(code30.startsWith(TV_SESSION_CODE_PREFIX));
assert.deepEqual(decodeTvSessionCode(code30), { deckId: 'everyday', seed: 'seed-1', roundSeconds: 30 });
ok('a 30-second session code round-trips, with the ACTUPTV. prefix');
const code60 = encodeTvSessionCode({ deckId: 'teampack-school', seed: 'seed-2', roundSeconds: 60 });
assert.deepEqual(decodeTvSessionCode(code60), { deckId: 'teampack-school', seed: 'seed-2', roundSeconds: 60 });
ok('a 60-second School Team Pack code round-trips');
const code90 = encodeTvSessionCode({ deckId: 'teampack-church', seed: 'seed-3', roundSeconds: 90 });
assert.deepEqual(decodeTvSessionCode(code90), { deckId: 'teampack-church', seed: 'seed-3', roundSeconds: 90 });
ok('a 90-second Church Team Pack code round-trips');
assert.deepEqual(decodeTvSessionCode(code60), decodeTvSessionCode(code60));
ok('the same code decoded twice gives the same session');
assert.deepEqual(decodeTvSessionCode(`  ${code60}\n`), decodeTvSessionCode(code60));
ok('a code pasted with surrounding whitespace still decodes');
assert.deepEqual(TV_ROUND_LENGTHS, [30, 60, 90]);
ok('the offered round lengths are 30 / 60 / 90 seconds');

// --- Same code, same queue on both devices ---
const words = Array.from({ length: 50 }, (_, i) => `Word ${i + 1}`);
const hostQueue = buildTvQueue(words, decodeTvSessionCode(code60).seed);
const guestQueue = buildTvQueue(words, decodeTvSessionCode(code60).seed);
assert.deepEqual(hostQueue, guestQueue);
ok('host and second device build the identical word queue from one code');
assert.deepEqual([...hostQueue].sort(), [...words].sort());
ok('the TV queue is a permutation — every word once, none missing');
assert.deepEqual(words, Array.from({ length: 50 }, (_, i) => `Word ${i + 1}`));
ok('the TV queue never mutates the input list');
assert.notDeepEqual(buildTvQueue(words, 'seed-a'), buildTvQueue(words, 'seed-b'));
ok('a different seed gives a different order');
assert.deepEqual(buildTvQueue([], 'any-seed'), []);
ok('an empty word list gives an empty TV queue');
assert.notEqual(newTvSeed(), newTvSeed());
ok('fresh TV seeds differ from each other');

// --- Tampered codes are rejected ---
assert.throws(() => decodeTvSessionCode('ACTUP1.abc'), /TV code/);
ok('a marketplace code (wrong prefix) is not a TV code');
assert.throws(() => decodeTvSessionCode(TV_SESSION_CODE_PREFIX), /empty/);
ok('a bare prefix with no body is rejected');
assert.throws(() => decodeTvSessionCode(`${TV_SESSION_CODE_PREFIX}!!!`), /could not be read/);
ok('a garbage body is rejected');
assert.throws(
  () => decodeTvSessionCode(craftCode({ v: 2, d: 'everyday', s: 'x', r: 60 })),
  /not an Act Up TV session/,
);
ok('a version-2 payload is rejected');
assert.throws(
  () => decodeTvSessionCode(craftCode({ v: 1, d: 'everyday', s: 'x', r: 45 })),
  /not an Act Up TV session/,
);
ok('a round length that was never offered (45s) is rejected');
assert.throws(
  () => decodeTvSessionCode(craftCode({ v: 1, d: '', s: 'x', r: 60 })),
  /not an Act Up TV session/,
);
ok('an empty deck id is rejected');
assert.throws(
  () => decodeTvSessionCode(craftCode({ v: 1, d: 'everyday', s: '', r: 60 })),
  /not an Act Up TV session/,
);
ok('an empty seed is rejected');
assert.throws(
  () => decodeTvSessionCode(craftCode({ v: 1, d: 'everyday', s: 'x' })),
  /not an Act Up TV session/,
);
ok('a payload missing the round length is rejected');
assert.throws(
  () => encodeTvSessionCode({ deckId: 'everyday', seed: 'x', roundSeconds: 45 }),
  /30, 60 or 90/,
);
ok('encoding a 45-second session throws before any code exists');
assert.throws(() => validateTvSession({ deckId: '', seed: 'x', roundSeconds: 60 }));
ok('validating a session with no deck throws');
for (const seconds of TV_ROUND_LENGTHS) {
  validateTvSession({ deckId: 'everyday', seed: 'x', roundSeconds: seconds });
}
ok('validating accepts all three offered round lengths');
assert.deepEqual(
  decodeTvSessionCode(encodeTvSessionCode({ deckId: '  everyday  ', seed: '  s1  ', roundSeconds: 60 })),
  { deckId: 'everyday', seed: 's1', roundSeconds: 60 },
);
ok('encoding trims stray spaces off the deck id and seed');

// --- Share text states the limit plainly ---
const shareText = buildTvShareText(code60, 'School Team Pack');
assert.ok(shareText.includes(code60));
assert.ok(shareText.includes('School Team Pack'));
assert.ok(shareText.includes('does not follow the host automatically yet'));
ok('the TV share text carries the code, the deck, and the no-sync line');

// --- Word lists: three packs, 50 unique each, short, family-friendly ---
const checkList = (list, name) => {
  assert.equal(list.length, 50, `${name} has 50 words`);
  assert.equal(new Set(list).size, 50, `${name} words are all unique`);
  for (const word of list) {
    assert.ok(typeof word === 'string' && word.trim().length > 0, `${name}: no blank words`);
    assert.ok(word.length <= 60, `${name}: "${word}" is short`);
  }
};
checkList(schoolWords, 'School Team Pack');
ok('School Team Pack has exactly 50 unique words');
checkList(churchWords, 'Church Team Pack');
ok('Church Team Pack has exactly 50 unique words');
checkList(companyWords, 'Company Team Pack');
ok('Company Team Pack has exactly 50 unique words');
const banned = ['sex', 'kill', 'gun', 'blood', 'drunk', 'nude'];
for (const list of [schoolWords, churchWords, companyWords]) {
  for (const word of list) {
    const lower = word.toLowerCase();
    for (const bad of banned) assert.ok(!lower.includes(bad), `${word} must not contain "${bad}"`);
  }
}
ok('all three team-pack lists are family-friendly');
const allWords = [...schoolWords, ...churchWords, ...companyWords];
assert.equal(new Set(allWords).size, allWords.length);
ok('no word is shared between the three packs');

console.log(`${n} phase 8 node checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/tvSession.ts src/game/teamPacks.ts src/game/queue.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)

# --- Wiring: registry, README, screens (grep — the registry pulls in
# Zustand stores, so it cannot compile in plain node) ---
N=34
N=$((N + 1)); grep -q 'actup_teampack_school' "$ROOT/src/decks/registry.ts" && grep -q 'actup_teampack_church' "$ROOT/src/decks/registry.ts" && grep -q 'actup_teampack_company' "$ROOT/src/decks/registry.ts" && echo "ok $N - registry carries all three team-pack product ids"
N=$((N + 1)); grep -q "audience: 'school'" "$ROOT/src/decks/registry.ts" && grep -q "audience: 'church'" "$ROOT/src/decks/registry.ts" && grep -q "audience: 'company'" "$ROOT/src/decks/registry.ts" && echo "ok $N - registry marks the packs school / church / company"
N=$((N + 1)); grep -q 'actup_teampack_school' "$ROOT/README.md" && grep -q 'actup_teampack_church' "$ROOT/README.md" && grep -q 'actup_teampack_company' "$ROOT/README.md" && echo "ok $N - README flip checklist carries all three team-pack product ids"
N=$((N + 1)); grep -q "router.push('/tv')" "$ROOT/src/app/decks.tsx" && echo "ok $N - deck select has the TV mode button"
N=$((N + 1)); grep -q 'TEAM PACKS' "$ROOT/src/app/store.tsx" && echo "ok $N - the Store has the Team Packs section"
N=$((N + 1)); grep -q 'does not follow the host automatically yet' "$ROOT/src/app/tv.tsx" && echo "ok $N - the TV screen states the no-live-sync limit"

echo "$N phase 8 checks passed"
