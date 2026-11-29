import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

export type SpeechPermission = 'granted' | 'denied' | 'undetermined';

type Options = {
  enabled: boolean;
  lang?: string;
  /** Words to bias the recognizer toward — the current deck's words. */
  contextualStrings?: string[];
  onResult: (transcript: string, isFinal: boolean) => void;
};

/**
 * Continuous speech recognition with auto-restart.
 *
 * The recognizer stops on its own after silence or a final result, so when
 * it ends (or errors) mid-round we start it again while `enabled` is true.
 * Microphone + speech-recognition permission is requested the first time
 * listening is enabled. `requestPermissionsAsync` asks for RECORD_AUDIO on
 * Android and microphone + speech recognition on iOS.
 *
 * NOTE: this needs a development build (`npx expo run:android` /
 * `npx expo run:ios`). Expo Go does not include this native module.
 */
export function useSpeechRecognition({
  enabled,
  lang = 'en-US',
  contextualStrings,
  onResult,
}: Options) {
  const [permission, setPermission] = useState<SpeechPermission>('undetermined');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shouldListenRef = useRef(false);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startListening = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: true,
        contextualStrings,
      });
    } catch {
      // Already running, or the module is unavailable — the
      // 'error'/'end' events will sort it out on the next cycle.
    }
  }, [lang, contextualStrings]);
  const startListeningRef = useRef(startListening);
  startListeningRef.current = startListening;

  const scheduleRestart = useCallback((delayMs: number) => {
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (shouldListenRef.current) startListeningRef.current();
    }, delayMs);
  }, []);

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript ?? '';
    if (transcript) onResultRef.current(transcript, event.isFinal);
  });

  useSpeechRecognitionEvent('start', () => setListening(true));

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    if (shouldListenRef.current) scheduleRestart(300);
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (event.error === 'not-allowed') {
      shouldListenRef.current = false;
      setPermission('denied');
      setError(event.message);
      return;
    }
    if (event.error === 'aborted') return;
    if (event.error === 'language-not-supported') {
      // The deck's language is not on this device's speech service
      // (Twi/Akan support is thin — see src/game/languages.ts). Do NOT
      // restart-loop: stop listening and surface the error instead.
      shouldListenRef.current = false;
      setListening(false);
      setError(
        event.message ||
          'This language is not supported by speech recognition on this phone.',
      );
      return;
    }
    if (shouldListenRef.current) scheduleRestart(500);
  });

  useEffect(() => {
    shouldListenRef.current = enabled;

    if (!enabled) {
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Module unavailable — nothing to stop.
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (cancelled) return;
        if (res.status !== 'granted') {
          setPermission('denied');
          return;
        }
        setPermission('granted');
        startListening();
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : 'Speech recognition unavailable',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Module unavailable — nothing to stop.
      }
    };
  }, [enabled, startListening]);

  return { permission, listening, error };
}
