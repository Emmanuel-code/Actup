/**
 * B2B team-building packs (Phase 8) — pure helpers, no React Native.
 *
 * A team pack is a normal deck with one extra property on DeckMeta
 * (`teamPack: { audience, eventFriendly }` — see src/decks/registry.ts):
 * an event-friendly, clean, group-play word list for a school, a
 * church, or a company. The words are the same shape as any deck
 * (50 actable words); only the audience label differs, and the store
 * groups them under one "Team Packs" section.
 *
 * This file takes a structural deck shape on purpose — importing the
 * registry here would pull in the Zustand stores, and this module
 * must stay compilable in plain node (see scripts/phase8-check.sh).
 */

/** Who the pack is made for. */
export type TeamPackAudience = 'school' | 'church' | 'company' | 'general';

/** The team-pack marker on a deck. */
export type TeamPackInfo = {
  audience: TeamPackAudience;
  /** True for every team pack: clean words, safe for a mixed group. */
  eventFriendly: boolean;
};

/** Plain label for an audience, for deck cards and the store. */
export function teamPackAudienceLabel(audience: TeamPackAudience): string {
  switch (audience) {
    case 'school':
      return 'School';
    case 'church':
      return 'Church';
    case 'company':
      return 'Company';
    case 'general':
      return 'General';
  }
}

/** True when the deck is a team pack. */
export function isTeamPack(deck: { teamPack?: TeamPackInfo }): boolean {
  return deck.teamPack !== undefined;
}

/**
 * The label shown on a team-pack deck card, e.g.
 * "Team Pack · School". Empty for ordinary decks.
 */
export function teamPackLabel(deck: { teamPack?: TeamPackInfo }): string {
  if (!deck.teamPack) return '';
  return `Team Pack · ${teamPackAudienceLabel(deck.teamPack.audience)}`;
}
