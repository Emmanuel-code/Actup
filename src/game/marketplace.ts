/**
 * The community marketplace (Phase 6) — pure logic, no backend.
 *
 * On-device first, by design: there is NO server and NO real money in
 * this phase. A deck is published on this phone, shared as text + an
 * import code another phone can paste in, and bought through the
 * simulated store (TEST MODE — see src/iap/shop.ts). Real payouts are
 * a later step: the README + the marketplace screen say exactly what
 * still needs the user (a payout provider/account + a backend to hold
 * real listings). Nothing about that is invented here.
 *
 * Money, as planned (labelled as the plan, not a live payout):
 * the creator keeps 70% of the sale price, Act Up keeps 30%.
 * The ledger (src/store/useCreatorStore.ts) tracks sales + earnings
 * on-device, clearly labelled simulated/test.
 */
import type { DeckLanguage } from './languages';

/** A deck listed in the marketplace. */
export type MarketplaceDeck = {
  /** Unique id, e.g. 'mp-<random>' for published decks. */
  id: string;
  title: string;
  subtitle: string;
  words: string[];
  language: DeckLanguage;
  /** One-time price in USD. 0 = free. */
  priceUsd: number;
  /** Who made it — 'You', or a community name for seed decks. */
  creator: string;
  /** Where it came from: a bundled sample, your publish, an import. */
  source: 'seed' | 'published' | 'imported';
  createdAt: number;
};

/** Price choices when publishing: Free, or $0.99 / $1.99 / $4.99. */
export const MARKETPLACE_PRICES: { label: string; priceUsd: number }[] = [
  { label: 'Free', priceUsd: 0 },
  { label: '$0.99', priceUsd: 0.99 },
  { label: '$1.99', priceUsd: 1.99 },
  { label: '$4.99', priceUsd: 4.99 },
];

/** The planned revenue split — creator keeps 70%, Act Up keeps 30%. */
export const CREATOR_SHARE = 0.7;
export const ACT_UP_SHARE = 0.3;

/** Min/max words for a publishable deck (same floor as AI decks: 10). */
export const MARKETPLACE_MIN_WORDS = 10;
export const MARKETPLACE_MAX_WORDS = 100;

/** Price label for a marketplace deck, e.g. '$1.99' or 'Free'. */
export function marketplacePriceLabel(priceUsd: number): string {
  return priceUsd <= 0 ? 'Free' : `$${priceUsd.toFixed(2)}`;
}

/**
 * The split, in whole cents — rounded so creator + Act Up always add
 * back up to the exact price (the creator's share rounds first, Act Up
 * takes the remainder).
 */
export function splitSale(priceUsd: number): {
  creatorCents: number;
  actUpCents: number;
} {
  const priceCents = Math.round(priceUsd * 100);
  const creatorCents = Math.round(priceCents * CREATOR_SHARE);
  return { creatorCents, actUpCents: priceCents - creatorCents };
}

/** Validate a deck before it can be published or imported. */
export function validateMarketplaceDeck(
  title: string,
  words: string[],
): string | null {
  if (!title.trim()) return 'Give your deck a title first.';
  if (title.trim().length > 60) return 'Keep the title under 60 characters.';
  if (words.length < MARKETPLACE_MIN_WORDS) {
    return `A deck needs at least ${MARKETPLACE_MIN_WORDS} words.`;
  }
  if (words.length > MARKETPLACE_MAX_WORDS) {
    return `A deck holds at most ${MARKETPLACE_MAX_WORDS} words.`;
  }
  const seen = new Set<string>();
  for (const word of words) {
    const clean = word.trim();
    if (!clean) return 'Remove any blank lines from the word list.';
    if (clean.length > 60) return `"${clean}" is too long — keep words short.`;
    const key = clean.toLowerCase();
    if (seen.has(key)) return `"${clean}" appears twice — each word once.`;
    seen.add(key);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Import codes — a compact encoded string of the deck, shareable anywhere.
// ---------------------------------------------------------------------------

/** Prefix every code carries, so a pasted code is recognised at a glance. */
export const IMPORT_CODE_PREFIX = 'ACTUP1.';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** UTF-8 encode without Buffer/btoa (neither exists reliably in Hermes). */
function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      // Surrogate pair → code point above U+FFFF.
      const low = text.charCodeAt(i + 1);
      const point =
        0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
      bytes.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
      i++;
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

function utf8Decode(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(
        ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f),
      );
    } else {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const point =
        ((b0 & 0x07) << 18) |
        ((b1 & 0x3f) << 12) |
        ((b2 & 0x3f) << 6) |
        (b3 & 0x3f);
      const offset = point - 0x10000;
      out += String.fromCharCode(
        0xd800 + (offset >> 10),
        0xdc00 + (offset & 0x3ff),
      );
    }
  }
  return out;
}

function base64UrlEncode(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += BASE64_ALPHABET[b0 >> 2];
    out += BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) {
      out += BASE64_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)];
    }
    if (i + 2 < bytes.length) {
      out += BASE64_ALPHABET[b2 & 0x3f];
    }
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(text: string): number[] {
  const clean = text.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) {
    throw new Error('Not a valid import code.');
  }
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n0 = BASE64_ALPHABET.indexOf(clean[i]);
    const n1 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const n2 =
      i + 2 < clean.length && clean[i + 2] !== '='
        ? BASE64_ALPHABET.indexOf(clean[i + 2])
        : 0;
    const n3 =
      i + 3 < clean.length && clean[i + 3] !== '='
        ? BASE64_ALPHABET.indexOf(clean[i + 3])
        : 0;
    if (n0 < 0 || n1 < 0 || n2 < 0 || n3 < 0) {
      throw new Error('Not a valid import code.');
    }
    bytes.push((n0 << 2) | (n1 >> 4));
    if (i + 2 < clean.length && clean[i + 2] !== '=') {
      bytes.push(((n1 & 0x0f) << 4) | (n2 >> 2));
    }
    if (i + 3 < clean.length && clean[i + 3] !== '=') {
      bytes.push(((n2 & 0x03) << 6) | n3);
    }
  }
  return bytes;
}

export type ImportCodePayload = {
  title: string;
  words: string[];
  language: DeckLanguage;
  priceUsd: number;
};

/** Encode a deck as a shareable import code. */
export function encodeImportCode(payload: ImportCodePayload): string {
  const json = JSON.stringify({
    v: 1,
    t: payload.title.trim(),
    w: payload.words.map((w) => w.trim()),
    l: payload.language,
    p: payload.priceUsd,
  });
  return IMPORT_CODE_PREFIX + base64UrlEncode(utf8Encode(json));
}

/** Decode a pasted import code back into a deck. Throws on bad input. */
export function decodeImportCode(code: string): ImportCodePayload {
  const trimmed = code.trim();
  if (!trimmed.startsWith(IMPORT_CODE_PREFIX)) {
    throw new Error('That does not look like an Act Up deck code.');
  }
  const body = trimmed.slice(IMPORT_CODE_PREFIX.length);
  if (!body) throw new Error('That code is empty.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(utf8Decode(base64UrlDecode(body)));
  } catch {
    throw new Error('That code could not be read — check it was pasted whole.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as { v?: unknown }).v !== 1 ||
    typeof (parsed as { t?: unknown }).t !== 'string' ||
    !Array.isArray((parsed as { w?: unknown }).w)
  ) {
    throw new Error('That code is not an Act Up deck.');
  }
  const { t, w, l, p } = parsed as {
    t: string;
    w: unknown[];
    l?: unknown;
    p?: unknown;
  };
  const words = w.filter((word): word is string => typeof word === 'string');
  const language: DeckLanguage =
    l === 'tw' || l === 'fr' || l === 'ga' || l === 'ee' || l === 'ha' || l === 'es'
      ? l
      : 'en';
  const priceUsd =
    typeof p === 'number' && p >= 0 && p <= 4.99 ? p : 0;
  const error = validateMarketplaceDeck(t, words);
  if (error) throw new Error(error);
  return { title: t, words, language, priceUsd };
}

/** The share text for a published deck: title + words + import code. */
export function buildDeckShareText(deck: MarketplaceDeck): string {
  return (
    `🎉 Play "${deck.title}" on Act Up!\n` +
    `${deck.words.length} words to act out.\n\n` +
    `Import it in the app: Deck Store → Community Marketplace → Import a deck, then paste this code:\n\n` +
    `${encodeImportCode(deck)}\n\n` +
    `Or just play these words:\n${deck.words.join(', ')}`
  );
}
