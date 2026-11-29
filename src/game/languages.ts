/**
 * Deck languages (Phase 6).
 *
 * The language is a property of the deck (DeckMeta.language), not a
 * screen or a setting: the deck card shows a small label, and the game
 * screen passes the deck's locale to speech recognition so the mic
 * hears that language.
 *
 * Live now: English, Twi, French, Spanish. Coming soon (registry entries, no
 * words yet): Ga, Ewe, Hausa — see "How to add a language
 * deck" in src/decks/registry.ts.
 *
 * Honest limit — Twi: the recognizer locale for Twi is Akan (`ak-GH`;
 * Twi is a dialect of Akan and has no separate BCP 47 code). Whether a
 * phone actually recognises Akan depends on the device's speech
 * service: Android's SpeechRecognizer and iOS's SFSpeechRecognizer
 * only support the locales they ship, and Akan support is thin. If the
 * device cannot do it, the recognizer reports `language-not-supported`
 * and the hook stops listening with an error instead of retry-looping
 * (see src/hooks/useSpeechRecognition.ts) — the round still runs, the
 * player can tilt to skip, but the mic will not hear Twi guesses on
 * that phone. Test on a real device before promising it.
 */
export type DeckLanguage = 'en' | 'tw' | 'fr' | 'ga' | 'ee' | 'ha' | 'es';

export type LanguageMeta = {
  /** Short label shown on deck cards, e.g. 'Twi'. */
  label: string;
  /**
   * BCP 47 locale handed to speech recognition (and, where the OS
   * supports it, to the speech service). Twi has no own code — Akan
   * (`ak-GH`) is the closest the platform understands.
   */
  speechLocale: string;
};

export const LANGUAGES: Record<DeckLanguage, LanguageMeta> = {
  en: { label: 'English', speechLocale: 'en-US' },
  tw: { label: 'Twi', speechLocale: 'ak-GH' },
  fr: { label: 'Français', speechLocale: 'fr-FR' },
  ga: { label: 'Ga', speechLocale: 'gaa-GH' },
  ee: { label: 'Ewe', speechLocale: 'ee-GH' },
  ha: { label: 'Hausa', speechLocale: 'ha-NG' },
  es: { label: 'Español', speechLocale: 'es-ES' },
};

/** Default language for decks that do not set one: English. */
export const DEFAULT_LANGUAGE: DeckLanguage = 'en';

/** Speech-recognition locale for a deck language. */
export function localeForLanguage(language: DeckLanguage | undefined): string {
  return LANGUAGES[language ?? DEFAULT_LANGUAGE].speechLocale;
}

/** Short label for a deck language, e.g. 'Twi'. */
export function languageLabel(language: DeckLanguage | undefined): string {
  return LANGUAGES[language ?? DEFAULT_LANGUAGE].label;
}

/** True for languages with a playable deck (words shipped). */
export function isLiveLanguage(language: DeckLanguage): boolean {
  return (
    language === 'en' ||
    language === 'tw' ||
    language === 'fr' ||
    language === 'es'
  );
}
