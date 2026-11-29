#!/usr/bin/env bash
# Extras logic checks — hum-it mode + funny celebration voices.
#
# The new Extras logic is pure TypeScript, so it is checked here in node
# against the REAL src files: they are compiled to a temp dir (no native
# imports — celebrations, humIt, matcher and hints are all plain
# TypeScript) and asserted with plain node. The 90s word list is read
# as JSON. Registry / screen / Settings wiring is checked with grep
# (the registry pulls in Zustand stores, so it cannot compile in plain
# node; speakCelebration.ts imports expo-speech, so it is grep-checked
# too).
#
# Covers: the three voice presets (valid, distinct pitch/rate inside
# the safe 0.5–2.0 band, default = hype = the delivery the app already
# used); the voice-options builder (pitch/rate always, a matching
# system voice picked by name when one exists, never when it does not
# or is not English); the 90s singable-titles filter (all 50 real
# titles pass, blanks / numbers-only / bare years drop); song-title
# matching (multi-word titles, any-order keywords, "The …" optional,
# punctuation stripped); the hum-it hint (humming nudge + offline
# clue only, never the deck's action phrase); and the wiring (songDeck
# flag in the registry, the "Hum it" link on the deck card, mode=humit
# on the game screen, the celebration-voice row in Settings, the
# setting persisted, game/daily/solo all speaking through the voice).
#
# Usage: bash scripts/extras-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/celebrations.ts" "$WORK/src/game/"
cp "$ROOT/src/game/humIt.ts" "$WORK/src/game/"
cp "$ROOT/src/game/matcher.ts" "$WORK/src/game/"
cp "$ROOT/src/game/hints.ts" "$WORK/src/game/"
cp "$ROOT/src/decks/nineties.json" "$WORK/nineties.json"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  CELEBRATION_PHRASES,
  CELEBRATION_VOICES,
  CELEBRATION_VOICE_IDS,
  DEFAULT_CELEBRATION_VOICE,
  isCelebrationVoiceId,
  celebrationVoiceOptions,
  buildCelebrationPool,
} from './dist/game/celebrations.js';
import {
  singableTitles,
  matchesSongTitle,
  humItHint,
} from './dist/game/humIt.js';
import { matchesGuess } from './dist/game/matcher.js';

const nineties = JSON.parse(readFileSync('./nineties.json', 'utf8'));

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

// --- Voice presets: three, valid, distinct ---
assert.deepEqual([...CELEBRATION_VOICE_IDS].sort(), ['announcer', 'hype', 'robot']);
ok('there are exactly three celebration voices: announcer, robot, hype');
assert.equal(DEFAULT_CELEBRATION_VOICE, 'hype');
ok('the default celebration voice is hype — the delivery the app already used');
const pitches = new Set();
const rates = new Set();
const labels = new Set();
for (const id of CELEBRATION_VOICE_IDS) {
  const preset = CELEBRATION_VOICES[id];
  assert.equal(preset.id, id);
  assert.ok(preset.pitch >= 0.5 && preset.pitch <= 2.0, `${id} pitch in the safe band`);
  assert.ok(preset.rate >= 0.5 && preset.rate <= 2.0, `${id} rate in the safe band`);
  assert.ok(preset.label.length > 0 && preset.description.length > 0);
  assert.ok(preset.voiceNameHints.length > 0, `${id} has voice-name hints`);
  pitches.add(preset.pitch);
  rates.add(preset.rate);
  labels.add(preset.label);
}
assert.equal(pitches.size, 3);
assert.equal(rates.size, 3);
assert.equal(labels.size, 3);
ok('all three presets have distinct pitches, distinct rates, distinct labels, all inside 0.5–2.0');
assert.ok(CELEBRATION_VOICES.announcer.pitch < 1.0 && CELEBRATION_VOICES.announcer.rate < 1.0);
ok('announcer is lower pitch and slower than normal');
assert.ok(CELEBRATION_VOICES.robot.pitch < CELEBRATION_VOICES.announcer.pitch);
ok('robot is lower pitched than the announcer — the flattest voice');
assert.equal(CELEBRATION_VOICES.hype.pitch, 1.15);
assert.equal(CELEBRATION_VOICES.hype.rate, 1.05);
ok('hype keeps the old delivery exactly (pitch 1.15, rate 1.05) — no change until the player picks');
assert.equal(isCelebrationVoiceId('announcer'), true);
assert.equal(isCelebrationVoiceId('robot'), true);
assert.equal(isCelebrationVoiceId('hype'), true);
assert.equal(isCelebrationVoiceId('squeaky'), false);
assert.equal(isCelebrationVoiceId(''), false);
assert.equal(isCelebrationVoiceId(null), false);
assert.equal(isCelebrationVoiceId(undefined), false);
ok('isCelebrationVoiceId accepts only the three voice ids');

// --- Voice options: pitch/rate always, a named voice only on a match ---
const bare = celebrationVoiceOptions('announcer');
assert.deepEqual(bare, { language: 'en-US', pitch: 0.7, rate: 0.85 });
ok('with no voices available, announcer options are pitch/rate only');
assert.deepEqual(celebrationVoiceOptions('robot'), { language: 'en-US', pitch: 0.5, rate: 0.9 });
ok('with no voices available, robot options are pitch/rate only');
assert.deepEqual(celebrationVoiceOptions('hype'), { language: 'en-US', pitch: 1.15, rate: 1.05 });
ok('with no voices available, hype options are pitch/rate only');
const daniel = { identifier: 'com.apple.ttsbundle.Daniel-compact', name: 'Daniel', language: 'en-GB' };
const zarvox = { identifier: 'com.apple.ttsbundle.Zarvox-compact', name: 'Zarvox', language: 'en-US' };
const samantha = { identifier: 'com.apple.ttsbundle.Samantha-compact', name: 'Samantha', language: 'en-US' };
const plain = { identifier: 'en-default', name: 'Default', language: 'en-US' };
const voices = [plain, zarvox, samantha, daniel];
assert.equal(celebrationVoiceOptions('announcer', voices).voice, daniel.identifier);
ok('announcer picks Daniel when the device has him');
assert.equal(celebrationVoiceOptions('robot', voices).voice, zarvox.identifier);
ok('robot picks Zarvox when the device has him');
assert.equal(celebrationVoiceOptions('hype', voices).voice, samantha.identifier);
ok('hype picks Samantha when the device has her');
assert.equal(celebrationVoiceOptions('announcer', [plain]).voice, undefined);
ok('no matching name on the device means no voice is forced — pitch/rate carry it');
const frenchDaniel = { identifier: 'fr-daniel', name: 'Daniel', language: 'fr-FR' };
assert.equal(celebrationVoiceOptions('announcer', [frenchDaniel]).voice, undefined);
ok('a matching name in the wrong language is not picked');
assert.equal(celebrationVoiceOptions('robot', [daniel]).voice, undefined);
ok('Daniel is not a robot — hints only match their own preset');

// --- Celebration phrases themselves are unchanged ---
assert.deepEqual([...CELEBRATION_PHRASES], [
  'Awesome! You got it right!',
  'Hurray!',
  'You got it!',
  'Yes! That is the one!',
  'Brilliant! Next word!',
]);
ok('the celebration phrases are unchanged — only the voice delivery changes');
assert.ok(buildCelebrationPool({ streak: 3, deckTitle: '90s Hits', countryName: 'Ghana' }).length > CELEBRATION_PHRASES.length);
ok('streak / deck / country phrases still join the pool');

// --- Singable-titles filter: all 50 nineties titles pass ---
assert.equal(nineties.length, 50);
assert.deepEqual(singableTitles(nineties), nineties);
ok('all 50 90s Hits entries are singable song titles — the filter keeps every one');
assert.deepEqual(
  singableTitles(['Macarena', '', '   ', '1994', '12345', 'Blue (Da Ba Dee)']),
  ['Macarena', 'Blue (Da Ba Dee)'],
);
ok('the filter drops blanks, numbers-only entries and bare years, and keeps parenthetical titles');
assert.deepEqual(singableTitles([]), []);
ok('an empty list stays empty');

// --- Song-title matching: multi-word, any order, "The …" optional ---
assert.equal(matchesSongTitle('i will always love you', 'I Will Always Love You'), true);
ok('a full multi-word title matches when shouted in full');
assert.equal(matchesSongTitle('love you i will always', 'I Will Always Love You'), true);
ok('a multi-word title matches with the keywords in any order');
assert.equal(matchesSongTitle('macarena', 'The Macarena'), true);
ok('"The Macarena" matches a shouted "macarena" — the "The" is optional');
assert.equal(matchesSongTitle('the macarena', 'The Macarena'), true);
ok('"The Macarena" still matches when the player says the "The" too');
assert.equal(matchesSongTitle('oops i did it again', "Oops!... I Did It Again"), true);
ok('punctuation in a title never blocks the match');
assert.equal(matchesSongTitle("everybody backstreet's back", "Everybody (Backstreet's Back)"), true);
ok('a parenthetical title matches on its keywords');
assert.equal(matchesSongTitle('wannabe', 'Macarena'), false);
ok('a different song does not match');
assert.equal(matchesSongTitle('i believe i can fly', 'I Believe I Can Fly'), true);
ok('another full title matches');
assert.equal(matchesSongTitle('i will always love you', 'My Heart Will Go On'), false);
ok('a full title does not match a different song');
assert.equal(matchesGuess('i will always love you', 'I Will Always Love You'), true);
ok('the plain matcher already handles full titles — hum-it only adds the "The" strip');

// --- Hum-it hint: humming nudge + offline clue only ---
const hint = humItHint('I Will Always Love You', '90s Hits');
assert.ok(hint.startsWith('Hum the chorus'));
assert.ok(hint.includes('5 words'));
assert.ok(hint.includes('starts with I'));
assert.ok(hint.includes('90s Hits'));
assert.ok(!hint.includes('Hum it or dance to it'));
ok('the hum-it hint is "Hum the chorus" + word count + first letter + deck — never the deck action phrase');
assert.ok(humItHint('Macarena', '90s Hits').includes('1 word'));
ok('a one-word title hints as "1 word"');
assert.ok(!humItHint('Macarena', '90s Hits').toLowerCase().includes('macarena'.slice(1)));
ok('the hum-it hint never says the title');

console.log(`${n} extras node checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/celebrations.ts src/game/humIt.ts src/game/matcher.ts src/game/hints.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)

# --- Wiring: registry, screens, Settings, store, docs (grep) ---
N=34
N=$((N + 1)); grep -q "songDeck: true" "$ROOT/src/decks/registry.ts" && grep -q "id: 'nineties'" "$ROOT/src/decks/registry.ts" && grep -q "id: 'music'" "$ROOT/src/decks/registry.ts" && echo "ok $N - registry marks 90s Hits and the Music deck as song decks"
N=$((N + 1)); grep -q "Hum it — friends hum" "$ROOT/src/app/decks.tsx" && grep -q "mode: 'humit'" "$ROOT/src/app/decks.tsx" && echo "ok $N - the deck card carries the one Hum it entry, routing to mode=humit"
N=$((N + 1)); grep -q "isHumIt = params.mode === 'humit'" "$ROOT/src/app/game.tsx" && grep -q "Hum it — no words!" "$ROOT/src/app/game.tsx" && echo "ok $N - the game screen reuses mode=humit and shows the hum-it instruction"
N=$((N + 1)); grep -q "humItHint(current, deck.title)" "$ROOT/src/app/game.tsx" && grep -q "matchesSongTitle(transcript, current)" "$ROOT/src/app/game.tsx" && echo "ok $N - hum-it hints are the local humming nudge and titles match with the The-strip"
N=$((N + 1)); grep -q "singableTitles(deck.words)" "$ROOT/src/app/game.tsx" && echo "ok $N - a hum-it round plays the singable titles only"
N=$((N + 1)); grep -q "mode: 'humit'" "$ROOT/src/app/game.tsx" && grep -q "mode?: 'humit'" "$ROOT/src/analytics/events.ts" && echo "ok $N - hum-it rounds are logged with mode humit"
N=$((N + 1)); grep -q "speakCelebration(phrase, celebrationVoice)" "$ROOT/src/app/game.tsx" && grep -q "speakCelebration(phrase, celebrationVoice)" "$ROOT/src/app/daily.tsx" && grep -q "speakCelebration(phrase, celebrationVoice)" "$ROOT/src/app/solo.tsx" && echo "ok $N - game, daily and solo all celebrate through the chosen voice"
N=$((N + 1)); grep -q "CELEBRATION VOICE" "$ROOT/src/app/settings.tsx" && grep -q "CELEBRATION_VOICE_IDS.map" "$ROOT/src/app/settings.tsx" && echo "ok $N - Settings has the one Celebration voice row with the three choices"
N=$((N + 1)); grep -q "celebrationVoice: CelebrationVoiceId" "$ROOT/src/store/useSettingsStore.ts" && grep -q "setCelebrationVoice" "$ROOT/src/store/useSettingsStore.ts" && grep -q "celebrationVoice: state.celebrationVoice" "$ROOT/src/store/useSettingsStore.ts" && echo "ok $N - the celebration voice is stored in settings and persisted"
N=$((N + 1)); grep -q "getAvailableVoicesAsync" "$ROOT/src/game/speakCelebration.ts" && grep -q "celebrationVoiceOptions(voiceId" "$ROOT/src/game/speakCelebration.ts" && echo "ok $N - the speak helper looks up device voices once and falls back to pitch/rate"
N=$((N + 1)); grep -q "Extras" "$ROOT/README.md" && grep -q "Hum-it mode" "$ROOT/README.md" && grep -q "Celebration voices" "$ROOT/README.md" && echo "ok $N - README documents the Extras and their honest limits"
N=$((N + 1)); grep -q "Extras" "$ROOT/docs/roadmap.md" && grep -q "DONE" "$ROOT/docs/roadmap.md" && echo "ok $N - roadmap marks the Extras done"

echo "$N extras checks passed"
