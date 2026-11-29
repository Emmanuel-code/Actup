import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useKeepAwake } from 'expo-keep-awake';
import { getDeck } from '../decks/registry';
import { localeForLanguage } from '../game/languages';
import kidsWords from '../decks/kids.json';
import { generateHint } from '../ai/gemini';
import { logEvent } from '../analytics/events';
import { canRequestHint, hintLeaksWord, localHint } from '../game/hints';
import { humItHint, matchesSongTitle, singableTitles } from '../game/humIt';
import { heldBackWords, loadDeckHistory, recordRound, type DeckHistory } from '../game/history';
import { matchesGuess } from '../game/matcher';
import { isNearMiss } from '../game/nearMiss';
import { buildFreshQueue, buildBattleQueue } from '../game/queue';
import { parseTournamentStage } from '../game/tournament';
import { useBattleStore } from '../store/useBattleStore';
import { useTournamentStore } from '../store/useTournamentStore';
import { randomCelebration } from '../game/celebrations';
import { speakCelebration } from '../game/speakCelebration';
import { useRoundTimer } from '../hooks/useRoundTimer';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useTiltToSkip } from '../hooks/useTiltToSkip';
import { useGameStore } from '../store/useGameStore';
import { useAiDecksStore } from '../store/useAiDecksStore';
import { useCreatorStore } from '../store/useCreatorStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { getCountry } from '../regions';
import CelebrationOverlay from '../components/CelebrationOverlay';
import {
  CELEBRATION_MS,
  COLORS,
  HINT_AFTER_SECONDS,
  NEAR_MISS_COOLDOWN_MS,
  NEAR_MISS_MS,
  ROUND_SECONDS,
} from '../theme';

type Phase = 'countdown' | 'playing' | 'done';

export default function GameScreen() {
  const params = useLocalSearchParams<{
    deckId?: string;
    /** 'tournament' | 'battle' | 'humit' — unset for a normal round. */
    mode?: string;
    /** Bracket stage, tournament rounds only. */
    stage?: string;
    /** Which team is playing, battle rounds only ('A' | 'B'). */
    battleTeam?: string;
    /** Shared seed, battle rounds only — both teams, same order. */
    battleSeed?: string;
  }>();
  const deckId = typeof params.deckId === 'string' ? params.deckId : 'everyday';
  const isTournament = params.mode === 'tournament';
  const tournamentStage = isTournament
    ? parseTournamentStage(params.stage)
    : null;
  const isBattle =
    params.mode === 'battle' &&
    (params.battleTeam === 'A' || params.battleTeam === 'B') &&
    typeof params.battleSeed === 'string' &&
    params.battleSeed.length > 0;
  const battleTeam = isBattle
    ? (params.battleTeam as 'A' | 'B')
    : null;
  const battleSeed = isBattle ? (params.battleSeed as string) : null;
  // Hum-it mode (Extras): only ever routed from a song deck's card
  // (90s Hits now, Music when it lands) — friends hum the song, the
  // player shouts the title. Same screen, same engine, same timer;
  // only the instruction, the word list and the hint change.
  const isHumIt = params.mode === 'humit';
  // Subscribe to the player's AI decks: an AI deck only resolves once its
  // store has hydrated, so the screen must re-render when it lands.
  // Same for marketplace decks (published + imported).
  const aiDecks = useAiDecksStore((s) => s.decks);
  const marketplacePublished = useCreatorStore((s) => s.published);
  const marketplaceImported = useCreatorStore((s) => s.imported);
  const deck = useMemo(
    () => getDeck(deckId),
    // The store subscriptions above exist only to re-render when the
    // stores hydrate — getDeck reads them via getState(), so the linter
    // sees the deps as unused. They are the re-render trigger, keep them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deckId, aiDecks, marketplacePublished, marketplaceImported],
  );
  const router = useRouter();
  const setLastResult = useGameStore((s) => s.setLastResult);

  // The screen must not sleep while the phone is on someone's forehead.
  useKeepAwake('act-up-round');

  const [phase, setPhase] = useState<Phase>('countdown');
  const [countdown, setCountdown] = useState(3);
  const [wordIndex, setWordIndex] = useState(0);
  const [guessedCount, setGuessedCount] = useState(0);
  const [heard, setHeard] = useState('');
  const [celebration, setCelebration] = useState<string | null>(null);
  const [burstKey, setBurstKey] = useState(0);

  // AI game master: stuck hints + close reactions. Both are transient —
  // the game screen stays word, timer, score, and nothing else permanent.
  const apiKey = useAiDecksStore((s) => s.apiKey);
  const continentId = useSettingsStore((s) => s.continentId);
  const countryId = useSettingsStore((s) => s.countryId);
  // Kids mode: the deck's words are swapped for the clean kids list and
  // the word renders bigger. Nothing else on this screen changes — the
  // layout stays word, timer, score. The store and AI decks are untouched.
  // Hum-it overrides the kids swap: the kids list is not songs, and a
  // hum-it round is only ever played on a song deck, whose titles are
  // clean already — so the singable titles win.
  const kidsMode = useSettingsStore((s) => s.kidsMode);
  const celebrationVoice = useSettingsStore((s) => s.celebrationVoice);
  const effectiveWords = useMemo(
    () =>
      isHumIt
        ? singableTitles(deck.words)
        : kidsMode
          ? kidsWords
          : deck.words,
    [isHumIt, kidsMode, deck.words],
  );
  const countryName = useMemo(
    () => getCountry(continentId, countryId)?.name,
    [continentId, countryId],
  );
  const [hintAvailable, setHintAvailable] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [nearMissKey, setNearMissKey] = useState(0);
  const nearMissOpacity = useRef(new Animated.Value(0)).current;
  const streakRef = useRef(0);
  const lastHintRequestAtRef = useRef<number | null>(null);
  const lastNearMissAtRef = useRef(0);
  const hintInFlightRef = useRef(false);

  // Refs are the source of truth mid-round; state mirrors them for rendering.
  // The queue loads async (deck history lives in AsyncStorage) and is
  // built fresh: shuffled differently every round, recent words held back.
  const [queue, setQueue] = useState<string[] | null>(null);
  const queueRef = useRef<string[] | null>(null);
  const historyRef = useRef<DeckHistory | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // Battle rounds use the SEEDED queue, not the freshness queue:
      // both teams must play the identical list in the identical order,
      // and battle words must not leak into the deck's freshness
      // history (see endRound — battle rounds record nothing there).
      if (isBattle && battleSeed) {
        const seeded = buildBattleQueue(effectiveWords, battleSeed);
        queueRef.current = seeded;
        setQueue(seeded);
        return;
      }
      const history = await loadDeckHistory(deck.id);
      if (cancelled) return;
      historyRef.current = history;
      const fresh = buildFreshQueue(
        effectiveWords,
        heldBackWords(history),
        history.lastOrder,
      );
      queueRef.current = fresh;
      setQueue(fresh);
    })();
    return () => {
      cancelled = true;
    };
  }, [deck.id, effectiveWords, isBattle, battleSeed]);
  const indexRef = useRef(0);
  const guessedRef = useRef<string[]>([]);
  const skippedRef = useRef<string[]>([]);
  const celebratingRef = useRef(false);
  const phaseRef = useRef<Phase>('countdown');
  phaseRef.current = phase;

  const word = queueRef.current?.[wordIndex] ?? '';

  const advanceWord = useCallback(
    (markGuessed: boolean) => {
      const current = queueRef.current?.[indexRef.current];
      if (current) {
        if (markGuessed) {
          guessedRef.current = [...guessedRef.current, current];
          setGuessedCount(guessedRef.current.length);
        } else {
          skippedRef.current = [...skippedRef.current, current];
        }
      }
      // A new word means a fresh hint clock: the old hint (and its offer)
      // belong to the word just left, and one hint per word is the max.
      setHintAvailable(false);
      setHint(null);
      setHintLoading(false);
      let next = indexRef.current + 1;
      if (queueRef.current && next >= queueRef.current.length) {
        // Outlasted the deck — reshuffle fresh, still holding recent words back.
        const history = historyRef.current;
        queueRef.current = buildFreshQueue(
          effectiveWords,
          history ? heldBackWords(history) : new Set(),
          queueRef.current,
        );
        next = 0;
      }
      indexRef.current = next;
      setWordIndex(next);
    },
    [effectiveWords],
  );

  const handleMatch = useCallback(() => {
    if (celebratingRef.current) return;
    celebratingRef.current = true;
    // The streak is consecutive correct guesses — a skip breaks it.
    streakRef.current += 1;
    const phrase = randomCelebration({
      streak: streakRef.current,
      deckTitle: deck.title,
      countryName,
    });
    setCelebration(phrase);
    setBurstKey((k) => k + 1);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    speakCelebration(phrase, celebrationVoice);
    advanceWord(true);
    setTimeout(() => {
      setCelebration(null);
      celebratingRef.current = false;
    }, CELEBRATION_MS);
  }, [advanceWord, celebrationVoice, countryName, deck.title]);

  const handleTranscript = useCallback(
    (transcript: string) => {
      setHeard(transcript);
      if (phaseRef.current !== 'playing' || celebratingRef.current) return;
      const current = queueRef.current?.[indexRef.current];
      if (!current) return;
      // Hum-it rounds match song titles ("The …" optional); every
      // other round matches the word as usual.
      if (
        isHumIt
          ? matchesSongTitle(transcript, current)
          : matchesGuess(transcript, current)
      ) {
        handleMatch();
        return;
      }
      // Close but not a match: a brief "So close!" flash + light haptic.
      // No sound (it could confuse the mic), no permanent UI, and never
      // the celebration — a near miss is not a correct guess.
      if (isNearMiss(transcript, current)) {
        const now = Date.now();
        if (now - lastNearMissAtRef.current < NEAR_MISS_COOLDOWN_MS) return;
        lastNearMissAtRef.current = now;
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setNearMissKey((k) => k + 1);
        nearMissOpacity.setValue(1);
        Animated.timing(nearMissOpacity, {
          toValue: 0,
          duration: NEAR_MISS_MS,
          useNativeDriver: true,
        }).start();
      }
    },
    [handleMatch, isHumIt, nearMissOpacity],
  );

  const handleSkip = useCallback(() => {
    if (phaseRef.current !== 'playing' || celebratingRef.current) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    streakRef.current = 0;
    advanceWord(false);
  }, [advanceWord]);

  const endRound = useCallback(() => {
    if (phaseRef.current === 'done') return;
    phaseRef.current = 'done';
    setPhase('done');
    void Speech.stop();
    const score = guessedRef.current.length;
    const guessed = [...guessedRef.current];
    const skipped = [...skippedRef.current];
    // Battle rounds record ONLY in the battle store and go back to the
    // battle screen — never into the deck history, never into the
    // normal results. The next team then plays the same seeded list.
    if (isBattle && battleTeam) {
      useBattleStore.getState().recordTeamResult(battleTeam, {
        correct: score,
        skipped: skipped.length,
        guessed,
      });
      router.replace('/battle');
      return;
    }
    // Remember this round so the next one feels fresh, not repeated.
    void recordRound(
      deck.id,
      [...guessed, ...skipped],
      queueRef.current ?? [],
    );
    setLastResult({
      deckId: deck.id,
      deckTitle: deck.title,
      score,
      guessed,
      skipped,
    });
    // On-device stats only — counts and the deck id, never words or audio.
    void logEvent('round_completed', {
      deckId: deck.id,
      wordsGuessed: score,
      durationSeconds: ROUND_SECONDS,
      ...(isHumIt ? { mode: 'humit' as const } : {}),
    });
    // Tournament rounds go back to the Events screen, not the normal
    // results — the bracket progress (advanced / champion) is the
    // result, and the Events screen shows it.
    if (isTournament && tournamentStage) {
      const { champion } = useTournamentStore
        .getState()
        .recordTournamentRound(tournamentStage, score);
      void logEvent('tournament_round_completed', {
        deckId: deck.id,
        wordsGuessed: score,
      });
      if (champion) {
        void logEvent('tournament_champion', { deckId: deck.id });
      }
      router.replace('/events');
      return;
    }
    router.replace('/results');
  }, [
    deck.id,
    deck.title,
    router,
    setLastResult,
    isBattle,
    battleTeam,
    isTournament,
    tournamentStage,
    isHumIt,
  ]);

  const remainingMs = useRoundTimer(
    ROUND_SECONDS * 1000,
    phase === 'playing',
    endRound,
  );
  const { permission, error: speechError } = useSpeechRecognition({
    enabled: phase === 'playing',
    // The mic hears the deck's language: Twi decks listen in Akan
    // (ak-GH), French decks in fr-FR. If the device cannot do that
    // language it reports language-not-supported and the hook stops
    // instead of retry-looping — see src/game/languages.ts.
    lang: localeForLanguage(deck.language),
    contextualStrings: effectiveWords,
    onResult: handleTranscript,
  });
  useTiltToSkip(phase === 'playing', handleSkip);

  // 3-2-1 countdown, then the round starts. Waits for the queue: the
  // round must never start on an empty word list.
  useEffect(() => {
    if (phase !== 'countdown' || queue === null) return;
    if (countdown === 0) {
      streakRef.current = 0;
      setPhase('playing');
      void logEvent('game_started', {
        deckId: deck.id,
        ...(isHumIt ? { mode: 'humit' as const } : {}),
      });
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const timer = setTimeout(() => setCountdown((c) => c - 1), 750);
    return () => clearTimeout(timer);
  }, [phase, countdown, queue, deck.id, isHumIt]);

  // Stuck hint: if no correct guess lands for HINT_AFTER_SECONDS on the
  // current word, offer one hint. The offer clears the moment the word
  // changes (advanceWord resets the hint state); one hint per word, max.
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = setTimeout(
      () => setHintAvailable(true),
      HINT_AFTER_SECONDS * 1000,
    );
    return () => clearTimeout(timer);
  }, [phase, wordIndex]);

  const requestHint = useCallback(() => {
    const current = queueRef.current?.[indexRef.current];
    if (
      !current ||
      phaseRef.current !== 'playing' ||
      hintInFlightRef.current ||
      !canRequestHint(lastHintRequestAtRef.current)
    ) {
      return;
    }
    lastHintRequestAtRef.current = Date.now();
    const showHint = (text: string, source: 'gemini' | 'local') => {
      // The word may have changed while Gemini was thinking — only show
      // the hint if it is still for the word on screen.
      if (queueRef.current?.[indexRef.current] !== current) return;
      setHint(text);
      void logEvent('hint_used', { deckId: deck.id, source });
    };
    if (isHumIt) {
      // Hum-it hints are the local humming nudge ONLY — never a Gemini
      // action description, because there is nothing to act. No key,
      // no network, no leak risk: the hint never says the title.
      showHint(humItHint(current, deck.title), 'local');
      return;
    }
    if (!apiKey) {
      // No key, no network: the offline clue, instantly.
      showHint(localHint(current, deck.title, deck.actionHint), 'local');
      return;
    }
    hintInFlightRef.current = true;
    setHintLoading(true);
    void generateHint(current, apiKey)
      .then((text) => {
        // A clue that says the word is not a clue — fall back locally.
        const leaks = hintLeaksWord(text, current);
        showHint(
          leaks ? localHint(current, deck.title, deck.actionHint) : text,
          leaks ? 'local' : 'gemini',
        );
      })
      .catch(() => {
        showHint(localHint(current, deck.title, deck.actionHint), 'local');
      })
      .finally(() => {
        hintInFlightRef.current = false;
        setHintLoading(false);
      });
  }, [apiKey, deck.id, deck.title, deck.actionHint, isHumIt]);

  // Never leave celebration speech running after leaving the screen.
  useEffect(() => () => {
    void Speech.stop();
  }, []);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / (ROUND_SECONDS * 1000)));

  if (queue === null) {
    return (
      <View style={styles.center}>
        <Text style={styles.countdownLabel}>Shuffling your deck…</Text>
        <Text style={styles.countdownHint}>
          Fresh words, no repeats from your last rounds.
        </Text>
      </View>
    );
  }

  if (phase === 'countdown') {
    return (
      <View style={styles.center}>
        <Text style={styles.countdownLabel}>Get ready…</Text>
        <Text style={styles.countdownNumber}>{countdown}</Text>
        <Text style={styles.countdownHint}>
          {isHumIt
            ? 'Phone on your forehead — friends hum it, no words!'
            : 'Phone on your forehead — friends act it out!'}
        </Text>
        <Pressable onPress={() => router.back()} style={styles.quitButton}>
          <Text style={styles.quitText}>Quit</Text>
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
        <Text style={styles.score}>{guessedCount} correct</Text>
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
        {hint !== null && (
          <Text style={styles.hint} numberOfLines={3}>
            💡 {hint}
          </Text>
        )}
        {hintAvailable && hint === null && (
          <Pressable
            onPress={requestHint}
            disabled={hintLoading}
            style={styles.hintButton}
          >
            <Text style={styles.hintButtonText}>
              {hintLoading ? 'Thinking…' : 'Need a hint?'}
            </Text>
          </Pressable>
        )}
        <Text style={styles.skipHint}>
          {isHumIt
            ? 'Hum it — no words! · Tilt down to skip'
            : 'Tilt the phone down to skip'}
        </Text>
      </View>

      <View style={styles.heardWrap}>
        <Text style={styles.heardLabel}>MIC HEARS</Text>
        <Text style={styles.heard} numberOfLines={2}>
          {heard || 'Listening…'}
        </Text>
      </View>

      {(permission === 'denied' || speechError) && (
        <Text style={styles.permissionWarning}>
          {speechError ??
            'Microphone blocked — allow it in Settings so the app can hear your guesses. You can still play and tilt to skip.'}
        </Text>
      )}

      {celebration !== null && (
        <CelebrationOverlay phrase={celebration} burstKey={burstKey} />
      )}

      {nearMissKey > 0 && (
        <Animated.View
          style={[styles.nearMiss, { opacity: nearMissOpacity }]}
          pointerEvents="none"
        >
          <Text style={styles.nearMissText}>So close!</Text>
        </Animated.View>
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
  hint: {
    color: COLORS.yellow,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 23,
    marginTop: 16,
    paddingHorizontal: 8,
  },
  hintButton: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 999,
    backgroundColor: COLORS.card,
  },
  hintButtonText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '700',
  },
  nearMiss: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearMissText: {
    color: COLORS.yellow,
    fontSize: 30,
    fontWeight: '900',
    backgroundColor: 'rgba(23, 16, 43, 0.85)',
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 12,
    overflow: 'hidden',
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
});
