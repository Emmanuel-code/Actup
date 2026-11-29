/**
 * Solo mode — the AI gives the clues and the player guesses ALONE.
 *
 * No friends needed: the phone stays in the player's hand (NOT on the
 * forehead) and shows a clue for the word on screen. The player reads
 * the clue, speaks guesses, the mic matches them — same 60-second
 * round, several words per round, from the Everyday deck.
 *
 * The clue: with a Gemini key set (Settings → AI Decks, the same key
 * the AI deck generator uses), Gemini writes an action-description
 * clue (buildHintPrompt — "You…" actions, never the word itself); the
 * local fallback (word count + first letter + action phrase) shows
 * instantly while Gemini thinks, and stays if Gemini fails or leaks
 * the word. Without a key the whole round runs offline on the local
 * clue. One entry point only: "Play solo" on the deck select screen.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useKeepAwake } from 'expo-keep-awake';
import everydayWords from '../decks/everyday.json';
import kidsWords from '../decks/kids.json';
import { generateHint } from '../ai/gemini';
import { logEvent } from '../analytics/events';
import { hintLeaksWord, localHint } from '../game/hints';
import { matchesGuess } from '../game/matcher';
import { buildQueue } from '../game/queue';
import { randomCelebration } from '../game/celebrations';
import { speakCelebration } from '../game/speakCelebration';
import { useRoundTimer } from '../hooks/useRoundTimer';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useAiDecksStore } from '../store/useAiDecksStore';
import { useSettingsStore } from '../store/useSettingsStore';
import CelebrationOverlay from '../components/CelebrationOverlay';
import { CELEBRATION_MS, COLORS, ROUND_SECONDS } from '../theme';

type Phase = 'countdown' | 'playing' | 'done';

export default function SoloScreen() {
  const router = useRouter();
  const kidsMode = useSettingsStore((s) => s.kidsMode);
  const celebrationVoice = useSettingsStore((s) => s.celebrationVoice);
  const apiKey = useAiDecksStore((s) => s.apiKey);

  useKeepAwake('act-up-solo');

  const words = useMemo(
    () => (kidsMode ? kidsWords : everydayWords),
    [kidsMode],
  );

  const [phase, setPhase] = useState<Phase>('countdown');
  const [countdown, setCountdown] = useState(3);
  const [queue, setQueue] = useState<string[]>(() => buildQueue(words));
  const [wordIndex, setWordIndex] = useState(0);
  const [guessedCount, setGuessedCount] = useState(0);
  const [heard, setHeard] = useState('');
  const [celebration, setCelebration] = useState<string | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  /** Gemini's clue for a word, when it answers. Null = local clue shows. */
  const [aiClue, setAiClue] = useState<{ word: string; text: string } | null>(
    null,
  );
  /** Words guessed this round, for the end-of-round screen. */
  const [guessedWords, setGuessedWords] = useState<string[]>([]);
  const phaseRef = useRef<Phase>('countdown');
  const queueRef = useRef(queue);
  // Sync refs after render (never during it) so callbacks mid-round
  // always see the current phase and queue.
  useEffect(() => {
    phaseRef.current = phase;
    queueRef.current = queue;
  });
  const indexRef = useRef(0);
  const guessedRef = useRef<string[]>([]);
  const skippedRef = useRef<string[]>([]);
  const celebratingRef = useRef(false);
  const clueRequestRef = useRef(0);

  const word = queue[wordIndex] ?? '';

  // The clue on screen: Gemini's action description when it has
  // answered for THIS word, otherwise the local fallback (word count +
  // first letter + action phrase), computed right here — no state, no
  // wait. A clue that says the word is thrown away, the local one stays.
  const clue =
    aiClue !== null && aiClue.word === word
      ? aiClue.text
      : localHint(word, 'Everyday', 'Act it out with your body');
  const clueFromAi = aiClue !== null && aiClue.word === word;

  // Ask Gemini for a richer clue for the current word. The local clue
  // is already showing, so a slow or failed call changes nothing.
  useEffect(() => {
    if (phase !== 'playing' || !word || !apiKey) return;
    const requestId = ++clueRequestRef.current;
    void generateHint(word, apiKey)
      .then((text) => {
        if (clueRequestRef.current !== requestId) return;
        if (hintLeaksWord(text, word)) return;
        setAiClue({ word, text });
        void logEvent('hint_used', { deckId: 'solo', source: 'gemini' });
      })
      .catch(() => {
        // Gemini failed — the local clue is already showing. Nothing breaks.
      });
  }, [phase, word, wordIndex, apiKey]);

  const advanceWord = useCallback(
    (markGuessed: boolean) => {
      const current = queueRef.current[indexRef.current];
      if (current) {
        if (markGuessed) {
          guessedRef.current = [...guessedRef.current, current];
          setGuessedCount(guessedRef.current.length);
        } else {
          skippedRef.current = [...skippedRef.current, current];
        }
      }
      let next = indexRef.current + 1;
      if (next >= queueRef.current.length) {
        queueRef.current = buildQueue(words);
        setQueue(queueRef.current);
        next = 0;
      }
      indexRef.current = next;
      setWordIndex(next);
    },
    [words],
  );

  const handleMatch = useCallback(() => {
    if (celebratingRef.current) return;
    celebratingRef.current = true;
    const phrase = randomCelebration({ deckTitle: 'Solo' });
    setCelebration(phrase);
    setBurstKey((k) => k + 1);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    speakCelebration(phrase, celebrationVoice);
    advanceWord(true);
    setTimeout(() => {
      setCelebration(null);
      celebratingRef.current = false;
    }, CELEBRATION_MS);
  }, [advanceWord, celebrationVoice]);

  const handleTranscript = useCallback(
    (transcript: string) => {
      setHeard(transcript);
      if (phaseRef.current !== 'playing' || celebratingRef.current) return;
      const current = queueRef.current[indexRef.current];
      if (!current) return;
      if (matchesGuess(transcript, current)) handleMatch();
    },
    [handleMatch],
  );

  const handleSkip = useCallback(() => {
    if (phaseRef.current !== 'playing' || celebratingRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    advanceWord(false);
  }, [advanceWord]);

  const endRound = useCallback(() => {
    if (phaseRef.current === 'done') return;
    phaseRef.current = 'done';
    setPhase('done');
    setGuessedWords([...guessedRef.current]);
    void Speech.stop();
    void logEvent('solo_completed', {
      deckId: 'solo',
      wordsGuessed: guessedRef.current.length,
      durationSeconds: ROUND_SECONDS,
    });
  }, []);

  const remainingMs = useRoundTimer(
    ROUND_SECONDS * 1000,
    phase === 'playing',
    endRound,
  );
  const { permission } = useSpeechRecognition({
    enabled: phase === 'playing',
    contextualStrings: words,
    onResult: handleTranscript,
  });

  // 3-2-1 countdown, then the round starts. The phase change happens
  // inside the timeout, not in the effect body.
  useEffect(() => {
    if (phase !== 'countdown') return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const timer = setTimeout(() => {
      if (countdown <= 1) {
        setPhase('playing');
        void logEvent('solo_started', { deckId: 'solo' });
      } else {
        setCountdown((c) => c - 1);
      }
    }, 750);
    return () => clearTimeout(timer);
  }, [phase, countdown]);

  // Never leave celebration speech running after leaving the screen.
  useEffect(() => () => {
    void Speech.stop();
  }, []);

  const playAgain = useCallback(() => {
    queueRef.current = buildQueue(words);
    setQueue(queueRef.current);
    indexRef.current = 0;
    guessedRef.current = [];
    skippedRef.current = [];
    setWordIndex(0);
    setGuessedCount(0);
    setGuessedWords([]);
    setHeard('');
    setCelebration(null);
    setAiClue(null);
    setCountdown(3);
    setPhase('countdown');
  }, [words]);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));

  if (phase === 'countdown') {
    return (
      <View style={styles.center}>
        <Text style={styles.countdownLabel}>Solo — get ready…</Text>
        <Text style={styles.countdownNumber}>{countdown}</Text>
        <Text style={styles.countdownHint}>
          The AI gives you a clue. You shout the word. 60 seconds, as many
          words as you can.
        </Text>
        <Pressable onPress={() => router.back()} style={styles.quitButton}>
          <Text style={styles.quitText}>Quit</Text>
        </Pressable>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={styles.center}>
        <Text style={styles.kicker}>SOLO · TIME UP</Text>
        <Text style={styles.score}>{guessedCount}</Text>
        <Text style={styles.scoreLabel}>
          {guessedCount === 1 ? 'word guessed' : 'words guessed'} on your own
        </Text>
        {guessedWords.length > 0 && (
          <Text style={styles.doneWords}>
            You got: {guessedWords.join(', ')}
          </Text>
        )}
        <Pressable style={styles.primaryButton} onPress={playAgain}>
          <Text style={styles.primaryButtonText}>Play solo again</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/decks')}>
          <Text style={styles.backLink}>← Back to decks</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.quitText}>✕ Quit</Text>
        </Pressable>
        <Text style={styles.scoreText}>{guessedCount} correct</Text>
      </View>

      <View style={styles.timerWrap}>
        <Text
          style={[styles.seconds, secondsLeft <= 10 && styles.secondsLow]}
        >
          {secondsLeft}s
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              secondsLeft <= 10 && styles.progressFillLow,
              { width: `${progress * 100}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.clueWrap}>
        <Text style={styles.clueLabel}>
          {clueFromAi ? 'AI CLUE' : 'CLUE'}
        </Text>
        <Text style={styles.clue}>{clue || 'Thinking of a clue…'}</Text>
        <Text style={styles.clueHint}>
          Read the clue, then shout your guess out loud.
        </Text>
        <Pressable style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipButtonText}>Skip this word →</Text>
        </Pressable>
      </View>

      <View style={styles.heardWrap}>
        <Text style={styles.heardLabel}>MIC HEARS</Text>
        <Text style={styles.heard} numberOfLines={2}>
          {heard || 'Listening…'}
        </Text>
      </View>

      {permission === 'denied' && (
        <Text style={styles.permissionWarning}>
          Microphone blocked — allow it in Settings so the app can hear your
          guesses.
        </Text>
      )}

      {celebration !== null && (
        <CelebrationOverlay phrase={celebration} burstKey={burstKey} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 32,
  },
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quitText: {
    color: COLORS.muted,
    fontSize: 16,
    fontWeight: '700',
  },
  quitButton: {
    marginTop: 40,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  scoreText: {
    color: COLORS.green,
    fontSize: 18,
    fontWeight: '800',
  },
  timerWrap: {
    marginTop: 24,
    alignItems: 'center',
  },
  seconds: {
    color: COLORS.text,
    fontSize: 56,
    fontWeight: '900',
  },
  secondsLow: {
    color: COLORS.red,
  },
  progressTrack: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.card,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
    backgroundColor: COLORS.yellow,
  },
  progressFillLow: {
    backgroundColor: COLORS.red,
  },
  clueWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clueLabel: {
    color: COLORS.muted,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
  },
  clue: {
    color: COLORS.text,
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 38,
    marginTop: 12,
  },
  clueHint: {
    color: COLORS.muted,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 20,
  },
  skipButton: {
    marginTop: 24,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 999,
    backgroundColor: COLORS.card,
  },
  skipButtonText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '700',
  },
  heardWrap: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 16,
    minHeight: 86,
  },
  heardLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
  },
  heard: {
    color: COLORS.text,
    fontSize: 18,
    marginTop: 6,
  },
  permissionWarning: {
    color: COLORS.yellow,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 16,
  },
  countdownLabel: {
    color: COLORS.muted,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  countdownNumber: {
    color: COLORS.yellow,
    fontSize: 140,
    fontWeight: '900',
    lineHeight: 160,
  },
  countdownHint: {
    color: COLORS.text,
    fontSize: 17,
    textAlign: 'center',
    lineHeight: 24,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
  },
  score: {
    color: COLORS.yellow,
    fontSize: 96,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 104,
    marginTop: 8,
  },
  scoreLabel: {
    color: COLORS.text,
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 16,
  },
  doneWords: {
    color: COLORS.muted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginTop: 36,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
