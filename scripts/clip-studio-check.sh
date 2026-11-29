#!/usr/bin/env bash
# Clip Studio v1 logic checks.
#
# The share sheet and the view capture need a real phone, but the pure
# logic — which words make the recap, and the recap text itself — is
# checked here in node against the REAL src/game/clipStudio.ts: it is
# compiled to a temp dir with stub native modules (react-native,
# expo-sharing, react-native-view-shot) and asserted with plain node.
#
# Usage: bash scripts/clip-studio-check.sh   (from the repo root)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/src/game" "$WORK/src/store" "$WORK/node_modules"
cp "$ROOT/src/game/clipStudio.ts" "$WORK/src/game/"
cp "$ROOT/src/store/useGameStore.ts" "$WORK/src/store/"
ln -s "$ROOT/node_modules/zustand" "$WORK/node_modules/zustand"
ln -s "$ROOT/node_modules/react" "$WORK/node_modules/react"
mkdir -p "$WORK/node_modules/@types"
ln -s "$ROOT/node_modules/@types/react" "$WORK/node_modules/@types/react"

stub() { # $1 = module name, $2 = index.js, $3 = index.d.ts
  mkdir -p "$WORK/node_modules/$1"
  printf '{"name":"%s","version":"0.0.0-stub","main":"index.js","types":"index.d.ts"}' "$1" \
    > "$WORK/node_modules/$1/package.json"
  printf '%s' "$2" > "$WORK/node_modules/$1/index.js"
  printf '%s' "$3" > "$WORK/node_modules/$1/index.d.ts"
}

stub react-native \
  "module.exports = { Share: { share: async () => ({ action: 'sharedAction' }) } };" \
  "import type * as React from 'react';
export declare const Share: { share(content: { message?: string }): Promise<{ action: string }> };
export declare class View extends React.Component<Record<string, unknown>> {}"

stub expo-sharing \
  "module.exports = { isAvailableAsync: async () => true, shareAsync: async () => {} };" \
  "export declare function isAvailableAsync(): Promise<boolean>;
export declare function shareAsync(url: string, options?: Record<string, unknown>): Promise<void>;"

stub react-native-view-shot \
  "module.exports = { captureRef: async () => 'file:///tmp/fake.png', releaseCapture: () => {} };" \
  "import type { RefObject } from 'react';
export declare function captureRef(view: RefObject<unknown>, options?: Record<string, unknown>): Promise<string>;
export declare function releaseCapture(uri: string): void;"

(cd "$WORK" && "$ROOT/node_modules/.bin/tsc" \
  src/game/clipStudio.ts src/store/useGameStore.ts \
  --outDir out --module commonjs --target es2020 --esModuleInterop \
  --skipLibCheck --moduleResolution node --ignoreDeprecations 6.0 --strict false)

cat > "$WORK/check.cjs" <<'EOF'
const { pickTopWords, buildRecapText } = require('./out/game/clipStudio.js');
const assert = require('assert');
// 1. longest-first, ties by play order, displayed in play order
assert.deepStrictEqual(
  pickTopWords(['Cat', 'Dancing Azonto', 'Dog', 'Pounding fufu', 'Run', 'Singing in the rain'], 3),
  ['Dancing Azonto', 'Pounding fufu', 'Singing in the rain']);
assert.deepStrictEqual(pickTopWords(['A', 'BB'], 5), ['A', 'BB']); // fewer than count
assert.deepStrictEqual(pickTopWords([], 5), []);
assert.deepStrictEqual(pickTopWords(['One', 'Two'], 0), []);
// 2. recap text: score, deck, nailed, stumped, CTA
const text = buildRecapText({ deckId: 'ghana', deckTitle: 'Ghana Edition', score: 12,
  guessed: ['Cat', 'Dancing Azonto', 'Pounding fufu', 'Jollof rice', 'Singing in the rain', 'Run'],
  skipped: ['Quantum physics', 'Moonwalk', 'Salsa', 'Tango'] });
assert.ok(text.includes('12 words in 60 seconds'));
assert.ok(text.includes('Deck: Ghana Edition'));
assert.ok(text.includes('Dancing Azonto') && text.includes('Pounding fufu'));
assert.ok(text.includes('Still got us: Quantum physics, Moonwalk, Salsa'));
assert.ok(!text.includes('Tango')); // only 3 skipped shown
assert.ok(text.includes('Play Act Up!'));
// 3. singular + empty lists
const t2 = buildRecapText({ deckId: 'everyday', deckTitle: 'Everyday', score: 1, guessed: ['Cat'], skipped: [] });
assert.ok(t2.includes('1 word in 60 seconds') && !t2.includes('Still got us'));
console.log('Clip Studio: all 8 logic checks passed.');
console.log('--- sample recap ---');
console.log(text);
EOF

node "$WORK/check.cjs"
