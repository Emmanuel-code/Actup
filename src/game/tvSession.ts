/**
 * TV mode sessions (Phase 8) — pure logic, no React Native.
 *
 * There is NO backend and NO live sync in this phase, so a TV session
 * is not a room — it is a short code the host shows and a second
 * device types in. The code carries everything the second device
 * needs to rebuild the IDENTICAL word queue: the deck id, the seed,
 * and the round length. Both devices run the same seeded shuffle
 * (src/game/queue.ts) over the same bundled deck, so the same code
 * always gives the same words in the same order.
 *
 * What this does NOT do, stated plainly wherever the code is shown:
 * the TV screen advances by hand — it does not follow the host
 * automatically, and the timer is not synced. The live version (host
 * advances, TV follows, timer in sync) needs a backend sync channel —
 * see the "TV / cast mode — live version" section in
 * docs/remote-play-live-seasons-design.md, which follows the same
 * Firebase RTDB design as remote play. Nothing about that is built
 * here.
 *
 * The code format mirrors the marketplace import code
 * (src/game/marketplace.ts): a readable prefix + base64url-encoded
 * JSON, encoded without Buffer/btoa (neither exists reliably in
 * Hermes). A tampered code — wrong prefix, bad base64, wrong version,
 * missing field, or a round length that was never offered — is
 * rejected with a plain-language error.
 */
import { seededShuffle } from './queue';

/** Prefix every TV session code carries, so it is recognised at a glance. */
export const TV_SESSION_CODE_PREFIX = 'ACTUPTV.';

/** Round lengths the TV setup offers, in seconds. */
export const TV_ROUND_LENGTHS: readonly number[] = [30, 60, 90];

/** What a TV session code carries. */
export type TvSessionPayload = {
  /** Deck id, e.g. 'everyday' or 'teampack-school'. */
  deckId: string;
  /** Seed for the word queue — same seed, same order, both devices. */
  seed: string;
  /** Round length in seconds — one of TV_ROUND_LENGTHS. */
  roundSeconds: number;
};

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** UTF-8 encode without Buffer/btoa (neither exists reliably in Hermes). */
function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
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
    throw new Error('Not a valid TV code.');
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
      throw new Error('Not a valid TV code.');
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

/** A fresh session seed — unique per session, shared by both devices. */
export function newTvSeed(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

/** Validate a session payload before it is encoded. Throws on bad input. */
export function validateTvSession(payload: TvSessionPayload): void {
  if (!payload.deckId.trim()) {
    throw new Error('Pick a deck first.');
  }
  if (!payload.seed.trim()) {
    throw new Error('That TV session has no seed.');
  }
  if (!TV_ROUND_LENGTHS.includes(payload.roundSeconds)) {
    throw new Error('Pick a round length of 30, 60 or 90 seconds.');
  }
}

/** Encode a session as a shareable code. */
export function encodeTvSessionCode(payload: TvSessionPayload): string {
  validateTvSession(payload);
  const json = JSON.stringify({
    v: 1,
    d: payload.deckId.trim(),
    s: payload.seed.trim(),
    r: payload.roundSeconds,
  });
  return TV_SESSION_CODE_PREFIX + base64UrlEncode(utf8Encode(json));
}

/** Decode a pasted TV code back into a session. Throws on bad input. */
export function decodeTvSessionCode(code: string): TvSessionPayload {
  const trimmed = code.trim();
  if (!trimmed.startsWith(TV_SESSION_CODE_PREFIX)) {
    throw new Error('That does not look like an Act Up TV code.');
  }
  const body = trimmed.slice(TV_SESSION_CODE_PREFIX.length);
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
    typeof (parsed as { d?: unknown }).d !== 'string' ||
    typeof (parsed as { s?: unknown }).s !== 'string' ||
    typeof (parsed as { r?: unknown }).r !== 'number'
  ) {
    throw new Error('That code is not an Act Up TV session.');
  }
  const payload: TvSessionPayload = {
    deckId: (parsed as { d: string }).d,
    seed: (parsed as { s: string }).s,
    roundSeconds: (parsed as { r: number }).r,
  };
  try {
    validateTvSession(payload);
  } catch {
    throw new Error('That code is not an Act Up TV session.');
  }
  return payload;
}

/**
 * The TV word queue: the deck's words in seeded order. Host and
 * second device call this with the same seed and get the identical
 * list — that is the whole two-device trick, and the only sync there
 * is. No freshness hold-backs here: the queue must be identical on
 * both devices, and the deck history must not tilt it.
 */
export function buildTvQueue(
  words: readonly string[],
  seed: string,
): string[] {
  return seededShuffle(words, seed);
}

/** The share text for a TV session: what it is + the code to paste. */
export function buildTvShareText(code: string, deckTitle: string): string {
  return (
    `📺 Play "${deckTitle}" on the big screen with Act Up!\n` +
    `Open Act Up → TV mode → Join TV mode, then paste this code:\n\n` +
    `${code}\n\n` +
    `The TV screen advances by hand — it does not follow the host automatically yet.`
  );
}
