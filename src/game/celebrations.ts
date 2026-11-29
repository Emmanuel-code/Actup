/**
 * Celebration phrases — one is picked at random on every correct guess.
 *
 * The base pool is the original set of phrases. The game master adds
 * context on top, all local — no API call per correct word, which would
 * be slow and costly mid-round:
 *
 * - Round streak: from 3 correct guesses in a row, streak phrases join
 *   the pool ("3 in a row! Unstoppable!").
 * - Deck name: the deck being played ("Ghana Edition champion!").
 * - Player's country: from onboarding ("Ghana stand up!").
 *
 * `buildCelebrationPool` is exported so node tests can check the pool
 * exactly; `randomCelebration` picks from it. Called with no context it
 * behaves exactly as before — the base pool only.
 */
export const CELEBRATION_PHRASES = [
  'Awesome! You got it right!',
  'Hurray!',
  'You got it!',
  'Yes! That is the one!',
  'Brilliant! Next word!',
] as const;

export type CelebrationContext = {
  /** Consecutive correct guesses this round, including this one. */
  streak?: number;
  /** Title of the deck being played, e.g. 'Ghana Edition'. */
  deckTitle?: string;
  /** Player's home country from onboarding, e.g. 'Ghana'. */
  countryName?: string;
};

/** Streak phrases only join the pool once the streak is worth shouting about. */
export const STREAK_THRESHOLD = 3;

function streakPhrases(streak: number): string[] {
  return [
    `${streak} in a row! Unstoppable!`,
    `${streak} in a row — on fire!`,
  ];
}

function deckPhrases(deckTitle: string): string[] {
  return [`${deckTitle} champion!`];
}

function countryPhrases(countryName: string): string[] {
  return [`${countryName} stand up!`];
}

/** The full pool a phrase is picked from for this correct guess. */
export function buildCelebrationPool(
  context: CelebrationContext = {},
): string[] {
  const pool: string[] = [...CELEBRATION_PHRASES];
  if (context.streak !== undefined && context.streak >= STREAK_THRESHOLD) {
    pool.push(...streakPhrases(context.streak));
  }
  if (context.deckTitle) {
    pool.push(...deckPhrases(context.deckTitle));
  }
  if (context.countryName) {
    pool.push(...countryPhrases(context.countryName));
  }
  return pool;
}

export function randomCelebration(context: CelebrationContext = {}): string {
  const pool = buildCelebrationPool(context);
  return pool[Math.floor(Math.random() * pool.length)];
}

// ---------------------------------------------------------------------------
// Funny celebration voices (Extras).
//
// The celebration PHRASES never change — only how they are spoken. Three
// presets, each a pitch + rate pair for `expo-speech` (SDK 58 docs:
// pitch 1.0 is normal, rate 1.0 is normal; `voice` takes an identifier
// from `Speech.getAvailableVoicesAsync()`). The docs state no hard
// numeric range for pitch/rate, so every value below stays inside the
// safe 0.5–2.0 band the platform clamps to anyway.
//
// - Announcer: low + slow, the game-show host.
// - Robot: very low + flat, even pace.
// - Hype friend: the delivery the app already used (pitch 1.15,
//   rate 1.05) — the DEFAULT, so nothing changes for existing players
//   until they pick a voice in Settings.
//
// True distinct voices depend on the device: when the phone exposes a
// TTS voice whose name matches a preset's hints (e.g. iOS "Daniel" for
// the announcer, "Zarvox" for the robot), that system voice is used;
// otherwise pitch/rate alone carry the character, which is the
// guaranteed part. The hints are best-effort name matches, never
// hardcoded identifiers — the docs warn identifiers differ per device.
// ---------------------------------------------------------------------------

export type CelebrationVoiceId = 'announcer' | 'robot' | 'hype';

export type CelebrationVoicePreset = {
  id: CelebrationVoiceId;
  /** Label shown in the Settings picker. */
  label: string;
  /** One-line description shown under the picker. */
  description: string;
  /** expo-speech pitch (1.0 = normal). */
  pitch: number;
  /** expo-speech rate (1.0 = normal). */
  rate: number;
  /** Lowercase name fragments to look for in the device's TTS voices. */
  voiceNameHints: string[];
};

export const CELEBRATION_VOICES: Record<
  CelebrationVoiceId,
  CelebrationVoicePreset
> = {
  announcer: {
    id: 'announcer',
    label: 'Announcer',
    description: 'Deep and slow, like a game-show host.',
    pitch: 0.7,
    rate: 0.85,
    voiceNameHints: ['daniel', 'fred', 'james', 'aaron'],
  },
  robot: {
    id: 'robot',
    label: 'Robot',
    description: 'Very low and flat, like a robot.',
    pitch: 0.5,
    rate: 0.9,
    voiceNameHints: ['zarvox', 'robot'],
  },
  hype: {
    id: 'hype',
    label: 'Hype friend',
    description: 'High and fast, like your loudest friend.',
    pitch: 1.15,
    rate: 1.05,
    voiceNameHints: ['samantha', 'karen', 'moira', 'tessa'],
  },
};

/** The three voice ids, in picker order. */
export const CELEBRATION_VOICE_IDS: CelebrationVoiceId[] = [
  'announcer',
  'robot',
  'hype',
];

/** What a player hears if they never touch the picker. */
export const DEFAULT_CELEBRATION_VOICE: CelebrationVoiceId = 'hype';

export function isCelebrationVoiceId(
  value: unknown,
): value is CelebrationVoiceId {
  return (
    typeof value === 'string' &&
    (CELEBRATION_VOICE_IDS as string[]).includes(value)
  );
}

/** A TTS voice as `expo-speech` reports it — kept structural so the
 * pure options builder below needs no native import and stays testable
 * in node. */
export type AvailableVoice = {
  identifier: string;
  name: string;
  language: string;
};

/**
 * The `Speech.speak` options for a celebration in this voice.
 *
 * `availableVoices` (from `Speech.getAvailableVoicesAsync()`) is
 * optional: when given, the first English voice whose name contains
 * one of the preset's hints is picked by identifier; when none
 * matches — the usual case on Android, where the hint names rarely
 * exist — the options carry pitch/rate only and the system default
 * voice speaks. Pitch/rate is the guaranteed part; the named voice
 * is a bonus.
 */
export function celebrationVoiceOptions(
  voiceId: CelebrationVoiceId,
  availableVoices: AvailableVoice[] = [],
): { language: string; pitch: number; rate: number; voice?: string } {
  const preset = CELEBRATION_VOICES[voiceId] ?? CELEBRATION_VOICES.hype;
  const options: {
    language: string;
    pitch: number;
    rate: number;
    voice?: string;
  } = { language: 'en-US', pitch: preset.pitch, rate: preset.rate };
  const match = availableVoices.find(
    (voice) =>
      voice.language.toLowerCase().startsWith('en') &&
      preset.voiceNameHints.some((hint) =>
        `${voice.name} ${voice.identifier}`.toLowerCase().includes(hint),
      ),
  );
  if (match) options.voice = match.identifier;
  return options;
}
