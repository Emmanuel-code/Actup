export const COLORS = {
  background: '#17102B',
  card: '#241744',
  cardBorder: '#3A2A63',
  text: '#FFFFFF',
  muted: '#B9A8D9',
  yellow: '#FFD23F',
  pink: '#FF4D8D',
  green: '#2ED573',
  red: '#FF5C5C',
} as const;

/** Length of one round, in seconds. */
export const ROUND_SECONDS = 60;

/** How long the celebration shows after a correct guess, in ms. */
export const CELEBRATION_MS = 1200;

/** Seconds stuck on one word with no correct guess before a hint is offered. */
export const HINT_AFTER_SECONDS = 10;

/**
 * Minimum gap between Gemini hint requests, so hints can't spam the API.
 * One hint per word is enforced by the game screen; this is the backstop.
 */
export const HINT_MIN_INTERVAL_MS = 8000;

/** Shortest gap between "So close!" pulses — the mic fires interim results constantly. */
export const NEAR_MISS_COOLDOWN_MS = 1500;

/** How long the "So close!" flash stays visible, in ms. */
export const NEAR_MISS_MS = 900;
