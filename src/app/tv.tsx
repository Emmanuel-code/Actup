/**
 * TV mode (Phase 8) — the feasible version: a big-word display.
 *
 * Two ways to use it:
 * (a) same-device — this phone is propped up as the display, the word
 *     renders giant, the timer runs large, and someone taps
 *     "Next word" by hand;
 * (b) second-device — the host shares a session code (deck + seed +
 *     round length) and the second device pastes it in "Join TV mode"
 *     and rebuilds the IDENTICAL word queue from the same seed.
 *
 * There is NO live sync: the TV screen advances by hand — it does not
 * follow the host automatically, and the timer is not synced. The
 * screen says so in one line, and the live version is written up in
 * docs/remote-play-live-seasons-design.md ("TV / cast mode — live
 * version"). Nothing about a backend is built or pretended here.
 *
 * The game screen is untouched — TV mode is its own display screen,
 * not a change to game.tsx. No mic, no scoring, no speech
 * recognition: this screen only SHOWS the word. The acting and the
 * guessing happen in the room, in front of it.
 *
 * Entry: the single "TV mode" button on the deck select screen.
 * Setup (pick deck → pick round length → show / join) and the display
 * are the two states of this one screen.
 */
import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { DECKS, getDeck, type DeckMeta } from '../decks/registry';
import { isDeckUnlockedFor } from '../iap/shop';
import { useSettingsStore } from '../store/useSettingsStore';
import { useShopStore } from '../store/useShopStore';
import { logEvent } from '../analytics/events';
import { useRoundTimer } from '../hooks/useRoundTimer';
import {
  buildTvQueue,
  buildTvShareText,
  decodeTvSessionCode,
  encodeTvSessionCode,
  newTvSeed,
  TV_ROUND_LENGTHS,
  type TvSessionPayload,
} from '../game/tvSession';
import { COLORS } from '../theme';

type SetupTab = 'host' | 'join';

function formatTime(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function TvScreen() {
  const router = useRouter();
  useKeepAwake('act-up-tv');

  const countryId = useSettingsStore((s) => s.countryId);
  const ownedProductIds = useShopStore((s) => s.ownedProductIds);
  const worldPass = useShopStore((s) => s.worldPass);

  // Decks the host may put on the TV: ones this phone can already
  // play. Locked decks live in the Store — TV mode is a display, not
  // a way around buying a deck.
  const playableDecks = useMemo(
    () =>
      DECKS.filter(
        (deck) =>
          !deck.comingSoon &&
          deck.words.length > 0 &&
          isDeckUnlockedFor(deck, countryId, ownedProductIds, worldPass),
      ),
    [countryId, ownedProductIds, worldPass],
  );

  const [tab, setTab] = useState<SetupTab>('host');
  const [selectedDeckId, setSelectedDeckId] = useState('everyday');
  const [roundSeconds, setRoundSeconds] = useState(60);

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  // The live session: null while setting up, set once the display
  // starts (host) or a code is joined (second device).
  const [session, setSession] = useState<TvSessionPayload | null>(null);
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);

  const sessionDeck: DeckMeta | null = session ? getDeck(session.deckId) : null;
  const queue = useMemo(
    () =>
      session && sessionDeck && sessionDeck.words.length > 0
        ? buildTvQueue(sessionDeck.words, session.seed)
        : [],
    // sessionDeck is derived from session; session is the real input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session],
  );

  const remainingMs = useRoundTimer(
    (session?.roundSeconds ?? 60) * 1000,
    session !== null && !timeUp,
    () => setTimeUp(true),
  );

  const startHost = () => {
    const deck = DECKS.find((d) => d.id === selectedDeckId) ?? DECKS[0];
    const payload: TvSessionPayload = {
      deckId: deck.id,
      seed: newTvSeed(),
      roundSeconds,
    };
    setSessionCode(encodeTvSessionCode(payload));
    setSession(payload);
    setWordIndex(0);
    setTimeUp(false);
    void logEvent('tv_mode_started', { deckId: deck.id });
  };

  const joinSession = () => {
    setJoinError(null);
    try {
      const payload = decodeTvSessionCode(joinCode);
      // The code must name a deck this phone actually has — getDeck
      // silently falls back to Everyday for unknown ids, so check the
      // id matches instead of trusting the fallback.
      const deck = getDeck(payload.deckId);
      if (deck.id !== payload.deckId || deck.words.length === 0) {
        setJoinError('That code names a deck this phone does not have.');
        return;
      }
      setSessionCode(joinCode.trim());
      setSession(payload);
      setWordIndex(0);
      setTimeUp(false);
      void logEvent('tv_mode_joined', { deckId: payload.deckId });
    } catch (err) {
      setJoinError(
        err instanceof Error ? err.message : 'That code could not be read.',
      );
    }
  };

  const shareCode = async () => {
    if (!sessionCode || !sessionDeck) return;
    try {
      await Share.share({
        message: buildTvShareText(sessionCode, sessionDeck.title),
      });
    } catch {
      // Share sheet dismissed — nothing to do.
    }
  };

  const endSession = () => {
    setSession(null);
    setSessionCode(null);
    setTimeUp(false);
    setWordIndex(0);
    setJoinCode('');
    setJoinError(null);
  };

  const restartTimer = () => {
    setWordIndex(0);
    setTimeUp(false);
  };

  // --- Display: the big word, the big timer, one Next button. ---
  if (session && sessionDeck && queue.length > 0) {
    const word = queue[wordIndex % queue.length];
    return (
      <View style={styles.displayContainer}>
        <Text style={styles.displayTimer}>{formatTime(remainingMs)}</Text>
        <Text style={styles.displayDeck}>
          {sessionDeck.title} · Word {(wordIndex % queue.length) + 1} of{' '}
          {queue.length}
        </Text>
        {timeUp ? (
          <View style={styles.timeUpBox}>
            <Text style={styles.timeUpText}>Time&rsquo;s up!</Text>
            <Text style={styles.timeUpSub}>
              {wordIndex} {wordIndex === 1 ? 'word' : 'words'} shown this
              round.
            </Text>
            <Pressable style={styles.nextButton} onPress={restartTimer}>
              <Text style={styles.nextButtonText}>Play again</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.bigWord}>{word}</Text>
            <Pressable
              style={styles.nextButton}
              onPress={() => setWordIndex((i) => i + 1)}
            >
              <Text style={styles.nextButtonText}>Next word →</Text>
            </Pressable>
          </>
        )}
        {sessionCode && (
          <Pressable onPress={shareCode}>
            <Text style={styles.codeLine}>
              TV code — share it so a second screen can join:{'\n'}
              {sessionCode}
            </Text>
          </Pressable>
        )}
        <Text style={styles.syncNote}>
          The TV screen advances by hand — it does not follow the host
          automatically yet.
        </Text>
        <Pressable onPress={endSession}>
          <Text style={styles.endLink}>End TV mode</Text>
        </Pressable>
      </View>
    );
  }

  // --- Setup: one screen — host a display, or join one with a code. ---
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.setupContainer}
    >
      <Text style={styles.title}>TV mode</Text>
      <Text style={styles.subtitle}>
        Put the word on the big screen — prop this phone up, or open the
        same words on a second device with a code. No mic, no score:
        this screen only shows the word.
      </Text>

      <View style={styles.tabRow}>
        <Pressable
          style={[styles.tabButton, tab === 'host' && styles.tabButtonActive]}
          onPress={() => setTab('host')}
        >
          <Text
            style={[
              styles.tabButtonText,
              tab === 'host' && styles.tabButtonTextActive,
            ]}
          >
            Show a word
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tabButton, tab === 'join' && styles.tabButtonActive]}
          onPress={() => setTab('join')}
        >
          <Text
            style={[
              styles.tabButtonText,
              tab === 'join' && styles.tabButtonTextActive,
            ]}
          >
            Join TV mode
          </Text>
        </Pressable>
      </View>

      {tab === 'host' ? (
        <>
          <Text style={styles.sectionLabel}>DECK</Text>
          {playableDecks.map((deck) => (
            <Pressable
              key={deck.id}
              style={[
                styles.deckRow,
                selectedDeckId === deck.id && styles.deckRowSelected,
              ]}
              onPress={() => setSelectedDeckId(deck.id)}
            >
              <Text style={styles.deckRowTitle}>{deck.title}</Text>
              <Text style={styles.deckRowMeta}>
                {deck.words.length} words
              </Text>
            </Pressable>
          ))}
          <Text style={styles.note}>
            Locked decks live in the Store.
          </Text>

          <Text style={styles.sectionLabel}>ROUND LENGTH</Text>
          <View style={styles.lengthRow}>
            {TV_ROUND_LENGTHS.map((seconds) => (
              <Pressable
                key={seconds}
                style={[
                  styles.lengthButton,
                  roundSeconds === seconds && styles.lengthButtonActive,
                ]}
                onPress={() => setRoundSeconds(seconds)}
              >
                <Text
                  style={[
                    styles.lengthButtonText,
                    roundSeconds === seconds &&
                      styles.lengthButtonTextActive,
                  ]}
                >
                  {seconds}s
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={styles.primaryButton} onPress={startHost}>
            <Text style={styles.primaryButtonText}>Show the big word</Text>
          </Pressable>
          <Text style={styles.note}>
            A code is shown on the display — share it and a second device
            can open the same words, in the same order.
          </Text>
        </>
      ) : (
        <>
          <Text style={styles.sectionLabel}>TV CODE</Text>
          <Text style={styles.joinHelp}>
            Paste the code from the host&rsquo;s TV screen. The second
            device rebuilds the same word list from the code — same deck,
            same order.
          </Text>
          <TextInput
            style={styles.codeInput}
            placeholder="ACTUPTV.…"
            placeholderTextColor={COLORS.muted}
            value={joinCode}
            onChangeText={setJoinCode}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
          />
          {joinError && <Text style={styles.error}>{joinError}</Text>}
          <Pressable
            style={styles.primaryButton}
            disabled={!joinCode.trim()}
            onPress={joinSession}
          >
            <Text style={styles.primaryButtonText}>Join display</Text>
          </Pressable>
          <Text style={styles.note}>
            The TV screen advances by hand — it does not follow the host
            automatically yet.
          </Text>
        </>
      )}

      <Pressable onPress={() => router.back()}>
        <Text style={styles.backLink}>← Back</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  setupContainer: {
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 6,
    marginBottom: 20,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  tabButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabButtonActive: {
    borderColor: COLORS.yellow,
  },
  tabButtonText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '800',
  },
  tabButtonTextActive: {
    color: COLORS.yellow,
  },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 8,
    marginBottom: 10,
  },
  deckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
  },
  deckRowSelected: {
    borderColor: COLORS.yellow,
    borderWidth: 2,
  },
  deckRowTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
  },
  deckRowMeta: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '700',
  },
  lengthRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  lengthButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  lengthButtonActive: {
    borderColor: COLORS.yellow,
  },
  lengthButtonText: {
    color: COLORS.muted,
    fontSize: 16,
    fontWeight: '800',
  },
  lengthButtonTextActive: {
    color: COLORS.yellow,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  joinHelp: {
    color: COLORS.muted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  codeInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 14,
    minHeight: 64,
  },
  error: {
    color: COLORS.red,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  note: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 14,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
  // --- Display ---
  displayContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  displayTimer: {
    color: COLORS.yellow,
    fontSize: 56,
    fontWeight: '900',
  },
  displayDeck: {
    color: COLORS.muted,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  bigWord: {
    color: COLORS.text,
    fontSize: 64,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 72,
    marginVertical: 40,
  },
  nextButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingHorizontal: 36,
    paddingVertical: 18,
    alignItems: 'center',
  },
  nextButtonText: {
    color: COLORS.background,
    fontSize: 22,
    fontWeight: '900',
  },
  timeUpBox: {
    alignItems: 'center',
    marginVertical: 40,
    gap: 12,
  },
  timeUpText: {
    color: COLORS.text,
    fontSize: 48,
    fontWeight: '900',
    textAlign: 'center',
  },
  timeUpSub: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 12,
  },
  codeLine: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 32,
  },
  syncNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 16,
  },
  endLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 24,
  },
});
