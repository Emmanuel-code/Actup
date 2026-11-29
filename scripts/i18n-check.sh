#!/usr/bin/env bash
# Internationalization checks — 20 new country decks + Spanish language deck.
#
# Covers: each new deck is exactly 50 unique actable words, no empty
# strings, no duplicates within or across decks (normalized: lowercase
# + diacritics stripped), no collisions with any pre-existing word list;
# every new deck is wired in src/decks/registry.ts with price $4.99 and
# its product id; country decks carry countryId + continentId; the
# Spanish deck is live (no comingSoon) with language 'es'; all 33
# product ids are unique; every picker country in src/regions.ts maps
# to its deck; Spanish is a live language in src/game/languages.ts.
#
# Usage: bash scripts/i18n-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cat > "$WORK/check.mjs" <<'EOF'
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.env.CHECK_ROOT;
const norm = (s) =>
  String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// file, registry id, product id, country id (country decks), continent, language
const NEW_DECKS = [
  ['uk.json', 'uk', 'actup_deck_uk', 'uk', 'europe'],
  ['us.json', 'us', 'actup_deck_us', 'us', 'north-america'],
  ['canada.json', 'canada', 'actup_deck_canada', 'canada', 'north-america'],
  ['india.json', 'india', 'actup_deck_india', 'india', 'asia'],
  ['brazil.json', 'brazil', 'actup_deck_brazil', 'brazil', 'south-america'],
  ['kenya.json', 'kenya', 'actup_deck_kenya', 'kenya', 'africa'],
  ['south-africa.json', 'south-africa', 'actup_deck_south_africa', 'south-africa', 'africa'],
  ['australia.json', 'australia', 'actup_deck_australia', 'australia', 'oceania'],
  ['france.json', 'france', 'actup_deck_france', 'france', 'europe'],
  ['germany.json', 'germany', 'actup_deck_germany', 'germany', 'europe'],
  ['spain.json', 'spain', 'actup_deck_spain', 'spain', 'europe'],
  ['italy.json', 'italy', 'actup_deck_italy', 'italy', 'europe'],
  ['japan.json', 'japan', 'actup_deck_japan', 'japan', 'asia'],
  ['china.json', 'china', 'actup_deck_china', 'china', 'asia'],
  ['south-korea.json', 'south-korea', 'actup_deck_south_korea', 'south-korea', 'asia'],
  ['mexico.json', 'mexico', 'actup_deck_mexico', 'mexico', 'north-america'],
  ['egypt.json', 'egypt', 'actup_deck_egypt', 'egypt', 'africa'],
  ['turkey.json', 'turkey', 'actup_deck_turkey', 'turkey', 'europe'],
  ['argentina.json', 'argentina', 'actup_deck_argentina', 'argentina', 'south-america'],
  ['netherlands.json', 'netherlands', 'actup_deck_netherlands', 'netherlands', 'europe'],
  ['spanish.json', 'spanish', 'actup_deck_spanish', null, null, 'es'],
];

let checks = 0;
const check = (cond, msg) => {
  checks++;
  assert.ok(cond, msg);
};

const readJson = (rel) =>
  JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));

// Pre-existing words (every deck JSON except the 21 new ones + AI samples).
const newFiles = new Set(NEW_DECKS.map(([f]) => f));
const existing = new Set();
for (const f of readdirSync(join(ROOT, 'src/decks'))) {
  if (!f.endsWith('.json') || newFiles.has(f)) continue;
  for (const w of readJson(`src/decks/${f}`)) existing.add(norm(w));
}
for (const f of readdirSync(join(ROOT, 'src/ai/samples'))) {
  const data = readJson(`src/ai/samples/${f}`);
  const words = Array.isArray(data) ? data : data.words || [];
  for (const w of words) existing.add(norm(w));
}

// 1. Each new deck: 50 entries, unique, non-empty, no collisions.
const newSeen = new Map();
for (const [file, id] of NEW_DECKS) {
  const words = readJson(`src/decks/${file}`);
  check(Array.isArray(words), `${id}: word list is an array`);
  check(words.length === 50, `${id}: exactly 50 words (got ${words.length})`);
  const normalized = words.map(norm);
  check(
    normalized.every((w) => w.length > 0),
    `${id}: no empty words`,
  );
  check(
    new Set(normalized).size === 50,
    `${id}: all 50 words unique within the deck`,
  );
  for (const w of normalized) {
    check(!existing.has(w), `${id}: "${w}" collides with a pre-existing word`);
    check(
      !newSeen.has(w),
      `${id}: "${w}" duplicates the ${newSeen.get(w)} deck`,
    );
    newSeen.set(w, id);
  }
}

// 2. Spanish deck is actually in Spanish (diacritics present).
const spanish = readJson('src/decks/spanish.json');
check(
  spanish.filter((w) => /[áéíóúñü]/.test(w)).length >= 5,
  'spanish: at least 5 entries carry Spanish diacritics',
);

// 3. Registry wiring.
const registry = readFileSync(join(ROOT, 'src/decks/registry.ts'), 'utf8');
for (const [file, id, productId, countryId, continentId, language] of NEW_DECKS) {
  check(registry.includes(`id: '${id}'`), `registry: deck '${id}' present`);
  check(
    registry.includes(`productId: '${productId}'`),
    `registry: '${id}' has product id ${productId}`,
  );
  if (countryId) {
    check(
      registry.includes(`countryId: '${countryId}'`),
      `registry: '${id}' has countryId ${countryId}`,
    );
    check(
      registry.includes(`continentId: '${continentId}'`),
      `registry: '${id}' has continentId ${continentId}`,
    );
  }
  if (language) {
    check(
      registry.includes(`language: '${language}'`),
      `registry: '${id}' has language ${language}`,
    );
  }
  check(registry.includes(`price: '$4.99'`), `registry: '${id}' priced $4.99`);
}
// Spanish is live, not coming soon.
const spanishBlock = registry.slice(registry.indexOf(`id: 'spanish'`));
check(
  !spanishBlock.slice(0, 400).includes('comingSoon'),
  'registry: spanish deck is not comingSoon',
);
check(
  spanishBlock.slice(0, 400).includes('words: spanishWords'),
  'registry: spanish deck uses spanishWords',
);

// 4. Product ids: 33 unique in the registry (productId / yearlyProductId
// fields only — a bare 'actup_deck_<language>' in a code comment is not one).
const productIds = [
  ...registry.matchAll(/productId: '(actup_[a-z0-9_]+)'/g),
  ...registry.matchAll(/yearlyProductId: '(actup_[a-z0-9_]+)'/g),
].map((m) => m[1]);
check(
  new Set(productIds).size === 33,
  `registry: 33 unique product ids (got ${new Set(productIds).size})`,
);
for (const [, , productId] of NEW_DECKS) {
  check(productIds.includes(productId), `registry: ${productId} listed`);
}

// 5. Regions: every picker country maps to its deck.
const regions = readFileSync(join(ROOT, 'src/regions.ts'), 'utf8');
const countries = [...regions.matchAll(/\{ id: '([^']+)', name: '[^']+'(?:, deckId: '([^']+)')? \}/g)];
check(countries.length === 22, `regions: 22 picker countries (got ${countries.length})`);
for (const [, countryId, deckId] of countries) {
  check(!!deckId, `regions: ${countryId} has a deckId`);
  check(
    registry.includes(`id: '${deckId}'`),
    `regions: ${countryId} deck '${deckId}' exists in the registry`,
  );
}
for (const [, id, , countryId] of NEW_DECKS) {
  if (!countryId) continue;
  check(
    regions.includes(`id: '${countryId}'`),
    `regions: country '${countryId}' (deck ${id}) is in the picker`,
  );
}

// 6. Spanish is a live language.
const languages = readFileSync(join(ROOT, 'src/game/languages.ts'), 'utf8');
check(
  languages.includes(`language === 'es'`),
  'languages: isLiveLanguage includes es',
);

console.log(`i18n checks passed: ${checks} checks`);
EOF

CHECK_ROOT="$ROOT" node "$WORK/check.mjs"
