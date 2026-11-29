/**
 * The daily word — one word, one 60-second round, once a day.
 *
 * The word is the same for every player (derived from the date, see
 * src/game/dailyWord.ts) and the round works fully offline: the phone
 * goes on the forehead, friends act the word out, the player shouts
 * the guess, the mic listens — exactly like a normal round, with one
 * word instead of a deck. Guess it and the round ends a win; run the
 * clock out and it is a loss. Either way the day is recorded and the
 * streak moves (see src/game/streak.ts — one missed day is forgiven).
 *
 * Playing again on the same day is allowed for fun, but it does not
 * change the streak or the recorded result for that day.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useKeepAwake } from 'expo-keep-awake';
import everydayWords from '../decks/everyday.json';
import kidsWords from '../decks/kids.json';
import { dailyWordForDate, todayKey } from '../game/dailyWord';
import { streakLabel } from '../game/streak';
import { matchesGuess } from '../game/matcher';
import { randomCelebration } from '../game/celebrations';
import { speakCelebration } from '../game/speakCelebration';
import { logEvent } from '../analytics/events';
import { useRoundTimer } from '../hooks/useRoundTimer';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useDailyStore } from '../store/useDailyStore';
import { useSettingsStore } from '../store/useSettingsStore';
import CelebrationOverlay from '../components/CelebrationOverlay';
import { CELEBRATION_MS, COLORS, ROUND_SECONDS } from '../theme';

type Phase = 'countdown' | 'playing' | 'done';

export default function DailyScreen() {
  const router = useRouter();
  const kidsMode = useSettingsStore((s) => s.kidsMode);
  const celebrationVoice = useSettingsStore((s) => s.celebrationVoice);
  const streak = useDailyStore((s) => s.streak);
  const lastPlayedDate = useDailyStore((s) => s.lastPlayedDate);
  const lastDailyResult = useDailyStore((s) => s.lastDailyResult);
  const recordDailyPlayed = useDailyStore((s) => s.recordDailyPlayed);

  useKeepAwake('act-up-daily');

  // The day is fixed when the screen opens — a midnight rollover
  // mid-round does not swap the word under the player.
  const [today] = useState(() => todayKey());
  const words = kidsMode ? kidsWords : everydayWords;
  const word = dailyWordForDate(words, today);
  const playedToday = lastPlayedDate === today;

  const [phase, setPhase] = useState<Phase>('countdown');
  const [countdown, setCountdown] = useState(3);
  const [heard, setHeard] = useState('');
  const [celebration, setCelebration] = useState<string | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [won, setWon] = useState(false);

  const phaseRef = useRef<Phase>('countdown');
  // Sync the ref after render (never during it) so callbacks mid-round
  // always see the current phase.
  useEffect(() => {
    phaseRef.current = phase;
  });
  const celebratingRef = useRef(false);
  const recordedRef = useRef(false);

  // Record the day exactly once, win or lose. Showing up is the
  // streak — a loss still counts as playing the daily word.
  const finish = useCallback(
    (didWin: boolean) => {
      if (recordedRef.current || phaseRef.current === 'done') return;
      recordedRef.current = true;
      phaseRef.current = 'done';
      setWon(didWin);
      setPhase('done');
      void Speech.stop();
      recordDailyPlayed(today, didWin ? 'won' : 'lost');
      void logEvent('daily_played', {
        deckId: 'daily',
        won: didWin,
        wordsGuessed: didWin ? 1 : 0,
        durationSeconds: ROUND_SECONDS,
      });
    },
    [recordDailyPlayed, today],
  );

  const handleTranscript = useCallback(
    (transcript: string) => {
      setHeard(transcript);
      if (phaseRef.current !== 'playing' || celebratingRef.current) return;
      if (!matchesGuess(transcript, word)) return;
      celebratingRef.current = true;
      const phrase = randomCelebration({ deckTitle: 'Daily word' });
      setCelebration(phrase);
      setBurstKey((k) => k + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      speakCelebration(phrase, celebrationVoice);
      setTimeout(() => {
        setCelebration(null);
        celebratingRef.current = false;
        finish(true);
      }, CELEBRATION_MS);
    },
    [finish, word, celebrationVoice],
  );

  const remainingMs = useRoundTimer(
    ROUND_SECONDS * 1000,
    phase === 'playing',
    () => finish(false),
  );
  const { permission } = useSpeechRecognition({
    enabled: phase === 'playing',
    contextualStrings: [word],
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
        void logEvent('game_started', { deckId: 'daily' });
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

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));

  if (phase === 'countdown') {
    return (
      <View style={styles.center}>
        <Text style={styles.countdownLabel}>Today&apos;s word — get ready…</Text>
        <Text style={styles.countdownNumber}>{countdown}</Text>
        <Text style={styles.countdownHint}>
          Phone on your forehead — friends act it out! One word, 60 seconds.
        </Text>
        {playedToday && (
          <Text style={styles.playedNote}>
            You already played today — another go is just for fun, it
            won&apos;t change your streak.
          </Text>
        )}
        <Pressable onPress={() => router.back()} style={styles.quitButton}>
          <Text style={styles.quitText}>Quit</Text>
        </Pressable>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={styles.center}>
        <Text style={styles.kicker}>DAILY WORD</Text>
        <Text style={styles.doneTitle}>
          {won ? 'You got it!' : 'Time up!'}
        </Text>
        <Text style={styles.doneWord}>Today&apos;s word was {word}</Text>
        <Text style={styles.doneStreak}>
          {streak > 0
            ? `${streakLabel(streak)}${lastDailyResult === 'won' ? ' · Keep it going tomorrow' : ''}`
            : 'Come back tomorrow for the next word.'}
        </Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.replace('/decks')}
        >
          <Text style={styles.primaryButtonText}>Play a party round</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/')}>
          <Text style={styles.backLink}>← Home</Text>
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
        <Text style={styles.score}>Daily word</Text>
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

      <View style={styles.wordWrap}>
        <Text style={styles.wordLabel}>YOUR WORD IS</Text>
        <Text style={[styles.word, kidsMode && styles.wordKids]}>{word}</Text>
        <Text style={styles.skipHint}>One word · 60 seconds · Shout it!</Text>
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
          guess.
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
  score: {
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
  wordWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordLabel: {
    color: COLORS.muted,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
  },
  word: {
    color: COLORS.text,
    fontSize: 46,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 54,
    marginTop: 12,
  },
  wordKids: {
    fontSize: 64,
    lineHeight: 72,
  },
  skipHint: {
    color: COLORS.muted,
    fontSize: 15,
    marginTop: 20,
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
  playedNote: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 24,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
  },
  doneTitle: {
    color: COLORS.yellow,
    fontSize: 44,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 12,
  },
  doneWord: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
  doneStreak: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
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
