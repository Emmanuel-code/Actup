/**
 * Creator decks — the deck property behind Phase 7's influencer /
 * celebrity decks (structure + one sample deck).
 *
 * A deck can carry an optional creator (`creator`) and an optional
 * limited-time end date (`limitedUntil`, ISO date `YYYY-MM-DD`). The
 * store and deck screens show "Creator Deck" + the creator name when
 * set, and a "Limited time" label with the end date when set.
 *
 * Expiry rule, decided here and stated in the UI: an expired limited
 * deck can no longer be BOUGHT, but a deck the player already owns
 * stays playable — it is theirs to keep, and the label says so. A
 * limited deck that was never owned simply shows as ended.
 *
 * The sample deck (src/decks/creator-sample.json) is a PLACEHOLDER:
 * creator name "Sample Creator", no real person, no endorsement. A
 * real creator deck will carry a real creator's name only once that
 * creator has agreed — nothing here invents one.
 *
 * Pure functions — no React Native — so they run in node tests
 * (see scripts/phase7-check.sh).
 */

/** Who made a creator deck. `handle` is their public handle, if any. */
export type CreatorInfo = {
  name: string;
  handle?: string;
};

/** The deck fields this module reads. */
export type CreatorDeckLike = {
  creator?: CreatorInfo;
  /** ISO date (YYYY-MM-DD) the limited window ends, if limited. */
  limitedUntil?: string;
};

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** "31 Dec 2027" from an ISO date; the raw string back when unparseable. */
export function formatLimitedDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return isoDate;
  return `${day} ${MONTHS[month - 1]} ${match[1]}`;
}

/**
 * The last playable moment of a limited window: the END of the
 * limitedUntil day, local time. A deck limited until 31 Dec is still
 * playable on 31 Dec, and expired on 1 Jan.
 */
export function limitedUntilEnd(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return new Date(year, month - 1, day, 23, 59, 59, 999);
}

/** True when the deck is limited and its window has ended. */
export function isCreatorDeckExpired(
  deck: CreatorDeckLike,
  now: Date = new Date(),
): boolean {
  if (!deck.limitedUntil) return false;
  const end = limitedUntilEnd(deck.limitedUntil);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

/** "Creator Deck · Sample Creator" — with "@handle" when one is set. */
export function creatorLabel(creator: CreatorInfo): string {
  return creator.handle
    ? `Creator Deck · ${creator.name} (${creator.handle})`
    : `Creator Deck · ${creator.name}`;
}

/** "Limited time · until 31 Dec 2027" — empty when not limited. */
export function limitedLabel(limitedUntil: string | undefined): string {
  if (!limitedUntil) return '';
  return `Limited time · until ${formatLimitedDate(limitedUntil)}`;
}

export type CreatorDeckStatus =
  | 'available'
  | 'limited'
  | 'expired-owned'
  | 'expired';

/**
 * What the UI should do with a creator deck: available (play/buy as
 * normal), limited (still in its window — show the end date), expired
 * but owned (playable, labelled "yours to keep"), or expired and never
 * owned (ended — not purchasable, not playable as a limited deck).
 */
export function creatorDeckStatus(
  deck: CreatorDeckLike,
  unlocked: boolean,
  now: Date = new Date(),
): CreatorDeckStatus {
  if (!deck.creator && !deck.limitedUntil) return 'available';
  if (!deck.limitedUntil) return 'available';
  if (!isCreatorDeckExpired(deck, now)) return 'limited';
  return unlocked ? 'expired-owned' : 'expired';
}
