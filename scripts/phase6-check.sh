#!/usr/bin/env bash
# Phase 6 logic checks — marketplace import codes + creator ledger,
# language locales, matcher diacritics, Twi/French + seed word lists.
#
# The new Phase 6 logic is pure TypeScript, so it is checked here in node
# against the REAL src files: they are compiled to a temp dir (no native
# imports — matcher, languages, marketplace are all plain TypeScript)
# and asserted with plain node. The word lists are read as JSON.
#
# Covers: import-code encode/decode round-trips (English, French
# accents, Twi ɛ/ɔ, emoji) and rejection of bad codes; the 70/30 split
# (creator + Act Up always add back to the exact price); publish
# validation; speech locales per language; matcher diacritic + Twi
# folding; Twi/French lists (50 unique each) and the three seed
# community decks (40 unique each).
#
# Usage: bash scripts/phase6-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game"
cp "$ROOT/src/theme.ts" "$WORK/src/"
cp "$ROOT/src/game/matcher.ts" "$WORK/src/game/"
cp "$ROOT/src/game/languages.ts" "$WORK/src/game/"
cp "$ROOT/src/game/marketplace.ts" "$WORK/src/game/"
cp "$ROOT/src/decks/twi.json" "$WORK/twi.json"
cp "$ROOT/src/decks/french.json" "$WORK/french.json"
cp "$ROOT/src/decks/marketplace-wedding.json" "$WORK/wedding.json"
cp "$ROOT/src/decks/marketplace-football.json" "$WORK/football.json"
cp "$ROOT/src/decks/marketplace-birthday.json" "$WORK/birthday.json"

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { normalize, matchesGuess } from './dist/game/matcher.js';
import {
  localeForLanguage,
  languageLabel,
  isLiveLanguage,
} from './dist/game/languages.js';
import {
  IMPORT_CODE_PREFIX,
  MARKETPLACE_PRICES,
  MARKETPLACE_MIN_WORDS,
  splitSale,
  validateMarketplaceDeck,
  encodeImportCode,
  decodeImportCode,
  marketplacePriceLabel,
  buildDeckShareText,
} from './dist/game/marketplace.js';

const twi = JSON.parse(readFileSync('./twi.json', 'utf8'));
const french = JSON.parse(readFileSync('./french.json', 'utf8'));
const wedding = JSON.parse(readFileSync('./wedding.json', 'utf8'));
const football = JSON.parse(readFileSync('./football.json', 'utf8'));
const birthday = JSON.parse(readFileSync('./birthday.json', 'utf8'));

let n = 0;
const ok = (label) => { n += 1; console.log(`ok ${n} - ${label}`); };

// --- Language locales: the mic hears the deck's language ---
assert.equal(localeForLanguage('en'), 'en-US');
ok('English deck listens in en-US');
assert.equal(localeForLanguage('tw'), 'ak-GH');
ok('Twi deck listens in Akan (ak-GH) — Twi has no own BCP 47 code');
assert.equal(localeForLanguage('fr'), 'fr-FR');
ok('French deck listens in fr-FR');
assert.equal(localeForLanguage(undefined), 'en-US');
ok('a deck with no language defaults to en-US');
assert.equal(localeForLanguage('ga'), 'gaa-GH');
assert.equal(localeForLanguage('ee'), 'ee-GH');
assert.equal(localeForLanguage('ha'), 'ha-NG');
assert.equal(localeForLanguage('es'), 'es-ES');
ok('coming-soon languages already have their locales mapped');
assert.equal(languageLabel('tw'), 'Twi');
assert.equal(languageLabel('fr'), 'Français');
ok('deck-card language labels read right');
assert.equal(isLiveLanguage('tw'), true);
assert.equal(isLiveLanguage('fr'), true);
assert.equal(isLiveLanguage('ga'), false);
ok('only en/tw/fr are live languages; Ga is still coming soon');

// --- Matcher: French accents + Twi ɛ/ɔ fold away ---
assert.equal(normalize('Café'), 'cafe');
ok('French accent strips for matching: café → cafe');
assert.equal(normalize('Écouter de la musique'), 'ecouter de la musique');
ok('É strips to E in a French phrase');
assert.equal(normalize('Ɔdɔ'), 'odo');
ok('Twi Ɔdɔ folds to odo');
assert.equal(normalize('Bɔ mpaeɛ'), 'bo mpaee');
ok('Twi ɛ/ɔ fold inside a phrase');
assert.equal(normalize('Manger une baguette!'), 'manger une baguette');
ok('punctuation still strips as before');
assert.ok(matchesGuess('je veux manger une baguette', 'Manger une baguette'));
ok('spoken French sentence matches the French deck word');
assert.ok(matchesGuess('odo', 'Ɔdɔ'));
ok('spoken "odo" matches the Twi word Ɔdɔ');
assert.ok(!matchesGuess('cat', 'Café'));
ok('unrelated words still do not match');

// --- Import codes: round-trip, accents, Twi, emoji; bad codes rejected ---
const deck = {
  title: 'Wedding Party',
  words: ['Cutting the cake', 'First dance', 'Catching the bouquet'],
  language: 'en',
  priceUsd: 1.99,
};
const code = encodeImportCode({
  ...deck,
  words: [...deck.words, ...Array.from({ length: 7 }, (_, i) => `Word ${i + 1}`)],
});
assert.ok(code.startsWith(IMPORT_CODE_PREFIX));
ok('import code carries the ACTUP1. prefix');
const back = decodeImportCode(code);
assert.equal(back.title, 'Wedding Party');
assert.equal(back.words.length, 10);
assert.equal(back.language, 'en');
assert.equal(back.priceUsd, 1.99);
ok('import code round-trips title, words, language and price');
const frenchCode = encodeImportCode({
  title: 'Français',
  words: Array.from({ length: 10 }, (_, i) => `Mot ${i + 1} café`),
  language: 'fr',
  priceUsd: 0,
});
assert.deepEqual(decodeImportCode(frenchCode).words[0], 'Mot 1 café');
ok('import code round-trips French accents');
const twiCode = encodeImportCode({
  title: 'Twi 🎉',
  words: ['Ɔdɔ', 'Bɔ mpaeɛ', ...Array.from({ length: 8 }, (_, i) => `Asa ${i + 1}`)],
  language: 'tw',
  priceUsd: 0.99,
});
const twiBack = decodeImportCode(twiCode);
assert.equal(twiBack.title, 'Twi 🎉');
assert.equal(twiBack.words[0], 'Ɔdɔ');
assert.equal(twiBack.language, 'tw');
ok('import code round-trips Twi ɛ/ɔ and an emoji title');
assert.throws(() => decodeImportCode('hello'), /Act Up deck code/);
ok('a random string is not an import code');
assert.throws(() => decodeImportCode('ACTUP1.!!!'), /valid import code|read/);
ok('garbage after the prefix is rejected');
assert.throws(() => decodeImportCode('ACTUP1.'), /empty/);
ok('an empty code body is rejected');
const tampered = code.slice(0, -2) + (code.endsWith('A') ? 'BB' : 'AA');
assert.throws(() => decodeImportCode(tampered), /read|deck/);
ok('a tampered code is rejected, not silently misread');
const shareText = buildDeckShareText({
  id: 'mp-x',
  title: 'Wedding Party',
  subtitle: '',
  words: ['First dance', 'Cutting the cake'],
  language: 'en',
  priceUsd: 0,
  creator: 'You',
  source: 'published',
  createdAt: 0,
});
assert.match(shareText, /Wedding Party/);
assert.match(shareText, new RegExp(IMPORT_CODE_PREFIX));
ok('share text carries the title and the import code');

// --- Creator ledger: the 70/30 split always adds back to the price ---
for (const price of [0.99, 1.99, 4.99]) {
  const { creatorCents, actUpCents } = splitSale(price);
  assert.equal(
    creatorCents + actUpCents,
    Math.round(price * 100),
    `$${price} split must add back to the price`,
  );
}
assert.deepEqual(splitSale(1.99), { creatorCents: 139, actUpCents: 60 });
ok('$1.99 sale: creator keeps $1.39, Act Up keeps $0.60');
assert.deepEqual(splitSale(0.99), { creatorCents: 69, actUpCents: 30 });
ok('$0.99 sale: creator keeps $0.69, Act Up keeps $0.30');
assert.deepEqual(splitSale(4.99), { creatorCents: 349, actUpCents: 150 });
ok('$4.99 sale: creator keeps $3.49, Act Up keeps $1.50');
assert.deepEqual(splitSale(0), { creatorCents: 0, actUpCents: 0 });
ok('a free deck splits to zero for everyone');
let creatorTotal = 0;
for (let i = 0; i < 10; i++) creatorTotal += splitSale(1.99).creatorCents;
assert.equal(creatorTotal, 1390);
ok('10 sales at $1.99 = $13.90 creator earnings, no rounding drift');
assert.equal(marketplacePriceLabel(0), 'Free');
assert.equal(marketplacePriceLabel(1.99), '$1.99');
ok('price labels read Free / $1.99');
assert.deepEqual(
  MARKETPLACE_PRICES.map((p) => p.priceUsd),
  [0, 0.99, 1.99, 4.99],
);
ok('publish price choices are Free / $0.99 / $1.99 / $4.99');

// --- Publish validation ---
assert.equal(validateMarketplaceDeck('Party', Array.from({ length: 10 }, (_, i) => `Word ${i}`)), null);
ok('a valid 10-word deck passes validation');
assert.match(validateMarketplaceDeck('', Array.from({ length: 10 }, (_, i) => `W${i}`)), /title/);
ok('an empty title is rejected');
assert.match(validateMarketplaceDeck('Party', ['One', 'Two']), new RegExp(`${MARKETPLACE_MIN_WORDS}`));
ok('fewer than 10 words is rejected');
assert.match(
  validateMarketplaceDeck('Party', [...Array.from({ length: 9 }, (_, i) => `W${i}`), 'W0']),
  /twice/,
);
ok('a duplicate word is rejected');
assert.match(
  validateMarketplaceDeck('Party', [...Array.from({ length: 9 }, (_, i) => `W${i}`), '   ']),
  /blank/,
);
ok('a blank word line is rejected');

// --- Word lists: Twi + French (50 unique each), seeds (40 unique each) ---
const checkList = (list, size, name) => {
  assert.equal(list.length, size, `${name} has ${size} words`);
  assert.equal(new Set(list).size, size, `${name} words are all unique`);
  for (const word of list) {
    assert.ok(typeof word === 'string' && word.trim().length > 0, `${name}: no blank words`);
    assert.ok(word.length <= 60, `${name}: "${word}" is short`);
  }
};
checkList(twi, 50, 'Twi');
ok('Twi deck has exactly 50 unique words');
checkList(french, 50, 'French');
ok('French deck has exactly 50 unique words');
assert.ok(twi.some((w) => /[ɛɔ]/.test(w)), 'Twi list uses ɛ/ɔ spellings');
ok('Twi list carries real Twi characters (ɛ/ɔ)');
assert.ok(french.some((w) => /[éèêàç]/.test(w)), 'French list uses accents');
ok('French list carries real French accents');
checkList(wedding, 40, 'Wedding Party seed');
checkList(football, 40, 'Football Fans seed');
checkList(birthday, 40, 'Birthday Bash seed');
ok('all three seed community decks have 40 unique words each');
const banned = ['sex', 'kill', 'gun', 'blood', 'drunk'];
for (const list of [wedding, football, birthday]) {
  for (const word of list) {
    const lower = word.toLowerCase();
    for (const bad of banned) assert.ok(!lower.includes(bad), `${word} must not contain "${bad}"`);
  }
}
ok('seed decks are family-friendly');

console.log(`${n} phase 6 checks passed`);
EOF

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/theme.ts src/game/matcher.ts src/game/languages.ts src/game/marketplace.ts \
  --outDir dist --module nodenext --moduleResolution nodenext \
  --target es2022 --strict --skipLibCheck)

(cd "$WORK" && node check.mjs)
