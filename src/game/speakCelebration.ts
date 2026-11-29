/**
 * Speaking a celebration in the player's chosen voice.
 *
 * Thin wrapper around `expo-speech`: it resolves the voice options
 * from `src/game/celebrations.ts` (pitch/rate + a matching system
 * voice when the device has one) and calls `Speech.speak`. The
 * available-voices lookup runs once per app session and is cached —
 * the celebration must fire the instant a guess lands, not after a
 * fresh device query every time. If the lookup fails, the celebration
 * still speaks with pitch/rate only.
 *
 * Kept in its own module (not in celebrations.ts) because that file
 * is pure and compiled in node checks — importing expo-speech there
 * would break them.
 */
import * as Speech from 'expo-speech';
import {
  celebrationVoiceOptions,
  type AvailableVoice,
  type CelebrationVoiceId,
} from './celebrations';

/** Null until the first lookup runs; an empty list means "looked, none". */
let cachedVoices: AvailableVoice[] | null = null;

export function speakCelebration(
  phrase: string,
  voiceId: CelebrationVoiceId,
): void {
  if (cachedVoices !== null) {
    Speech.speak(phrase, celebrationVoiceOptions(voiceId, cachedVoices));
    return;
  }
  void Speech.getAvailableVoicesAsync()
    .then((voices) => {
      cachedVoices = voices;
      Speech.speak(phrase, celebrationVoiceOptions(voiceId, cachedVoices));
    })
    .catch(() => {
      // No voice list (or the lookup threw) — pitch/rate only, the
      // celebration still sounds. Never silence a correct guess.
      Speech.speak(phrase, celebrationVoiceOptions(voiceId));
    });
}
