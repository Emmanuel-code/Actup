/**
 * Events — the ONE entry point for Phase 7's live & social play.
 *
 * One screen, two features, each one tap away:
 * - the weekly tournament (async bracket, on-device — see
 *   src/game/tournament.ts), with the LOCAL leaderboard (this phone
 *   only, labelled honestly as such);
 * - battle mode (two teams, same words — the setup + results live on
 *   /battle, this screen just links there).
 *
 * There is NO live global play in this build: no backend, no real
 * opponents, no global board. The live version is a design doc
 * (docs/live-tournaments-design.md), and this screen says so in one
 * line instead of pretending otherwise.
 *
 * Entry: the single "Events" button on the deck select screen. Home
 * is untouched.
 */
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getDeck } from '../decks/registry';
import { logEvent } from '../analytics/events';
import {
  ROUND_THRESHOLDS,
  TOURNAMENT_STAGES,
  stageLabel,
  tournamentDeckIdForWeek,
  weekKey,
  weekRangeLabel,
  type TournamentStage,
} from '../game/tournament';
import {
  localLeaderboard,
  useTournamentStore,
} from '../store/useTournamentStore';
import { COLORS } from '../theme';

export default function EventsScreen() {
  const router = useRouter();
  const stage = useTournamentStore((s) => s.stage);
  const bestByStage = useTournamentStore((s) => s.bestByStage);
  const weeklyHistory = useTournamentStore((s) => s.weeklyHistory);
  const lastRound = useTournamentStore((s) => s.lastRound);
  const storedWeekKey = useTournamentStore((s) => s.weekKey);
  const ensureCurrentWeek = useTournamentStore((s) => s.ensureCurrentWeek);

  useEffect(() => {
    ensureCurrentWeek();
    void logEvent('events_opened');
  }, [ensureCurrentWeek]);

  // The store resets on Monday; before it hydrates, fall back to the
  // current week so the screen never shows a blank week.
  const currentWeekKey = storedWeekKey ?? weekKey();
  const tournamentDeckId = tournamentDeckIdForWeek(currentWeekKey);
  const tournamentDeck = getDeck(tournamentDeckId);
  const board = localLeaderboard(weeklyHistory);
  const isChampion = stage === 'champion';
  const nextStage = isChampion ? null : (stage as TournamentStage);
  const lastRoundThisWeek =
    lastRound && lastRound.weekKey === currentWeekKey ? lastRound : null;

  const playNextRound = () => {
    if (!nextStage) return;
    router.push({
      pathname: '/game',
      params: {
        deckId: tournamentDeckId,
        mode: 'tournament',
        stage: nextStage,
      },
    });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Events</Text>
      <Text style={styles.subtitle}>
        The weekly tournament and battle mode — played on this phone, with
        the people in the room. Live global play (real opponents, a real
        worldwide board) needs a backend first — see the note at the
        bottom.
      </Text>

      {/* Weekly tournament — the async bracket. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>WEEKLY TOURNAMENT</Text>
        <Text style={styles.cardTitle}>
          Week of {weekRangeLabel(currentWeekKey)}
        </Text>
        <Text style={styles.cardSubtitle}>
          This week&apos;s deck: {tournamentDeck.title} — free to play all
          week. Clear each round&apos;s bar to advance: quarter-final,
          semi-final, final.
        </Text>

        {TOURNAMENT_STAGES.map((round) => {
          const best = bestByStage[round] ?? 0;
          const cleared = best >= ROUND_THRESHOLDS[round];
          const isNext = round === nextStage;
          return (
            <View key={round} style={styles.stageRow}>
              <Text style={styles.stageName}>
                {cleared ? '✓ ' : isNext ? '▶ ' : '· '}
                {stageLabel(round)}
              </Text>
              <Text style={styles.stageMeta}>
                need {ROUND_THRESHOLDS[round]}
                {best > 0 ? ` · best ${best}` : ''}
              </Text>
            </View>
          );
        })}

        {lastRoundThisWeek && (
          <Text style={styles.lastRound}>
            {lastRoundThisWeek.passed
              ? `${stageLabel(lastRoundThisWeek.stage)}: ${lastRoundThisWeek.score} correct — you advanced!`
              : `${stageLabel(lastRoundThisWeek.stage)}: ${lastRoundThisWeek.score} correct — needed ${ROUND_THRESHOLDS[lastRoundThisWeek.stage]}. Try again!`}
          </Text>
        )}

        {isChampion ? (
          <View style={styles.championBadge}>
            <Text style={styles.championBadgeText}>
              🏆 Champion this week — come back Monday for the next bracket
            </Text>
          </View>
        ) : (
          <Pressable style={styles.primaryButton} onPress={playNextRound}>
            <Text style={styles.primaryButtonText}>
              Play {stageLabel(nextStage as TournamentStage)} — need{' '}
              {ROUND_THRESHOLDS[nextStage as TournamentStage]} correct
            </Text>
          </Pressable>
        )}
      </View>

      {/* Local leaderboard — this phone only, labelled as such. */}
      <Text style={styles.sectionLabel}>
        LEADERBOARD — ON THIS PHONE ONLY
      </Text>
      {board.length === 0 ? (
        <Text style={styles.emptyNote}>
          No tournament weeks yet. Finish a bracket round and your weekly
          total lands here. This board never leaves this phone — a real
          global board needs the backend in the design doc.
        </Text>
      ) : (
        board.map((entry, index) => (
          <View key={entry.weekKey} style={styles.boardRow}>
            <Text style={styles.boardRank}>#{index + 1}</Text>
            <Text style={styles.boardWeek}>
              Week of {weekRangeLabel(entry.weekKey)}
              {entry.champion ? ' 🏆' : ''}
            </Text>
            <Text style={styles.boardTotal}>{entry.total}</Text>
          </View>
        ))
      )}

      {/* Battle mode — setup + results live on /battle. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>BATTLE MODE</Text>
        <Text style={styles.cardTitle}>Two teams, same words</Text>
        <Text style={styles.cardSubtitle}>
          Team A plays a round, then Team B plays the identical word list
          in the identical order. Most correct wins — a tie goes to the
          team that skipped fewer words.
        </Text>
        <Pressable
          style={styles.secondaryButton}
          onPress={() => router.push('/battle')}
        >
          <Text style={styles.secondaryButtonText}>Battle mode →</Text>
        </Pressable>
      </View>

      <Text style={styles.liveNote}>
        Live tournaments — coming later: real opponents, matchmaking and a
        worldwide leaderboard need a backend (matchmaking, score
        submission, anti-cheat). The plan is written up in
        docs/live-tournaments-design.md. Until then, the bracket above is
        the tournament — async, on this phone, same deck every week.
      </Text>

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
  container: {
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
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 24,
    marginBottom: 10,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 6,
  },
  cardSubtitle: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 12,
  },
  stageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.cardBorder,
  },
  stageName: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  stageMeta: {
    color: COLORS.yellow,
    fontSize: 14,
    fontWeight: '700',
  },
  lastRound: {
    color: COLORS.green,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
    marginTop: 12,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 17,
    fontWeight: '900',
  },
  secondaryButton: {
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: COLORS.yellow,
    fontSize: 17,
    fontWeight: '900',
  },
  championBadge: {
    borderWidth: 1,
    borderColor: COLORS.green,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  championBadgeText: {
    color: COLORS.green,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 21,
  },
  emptyNote: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 8,
  },
  boardRank: {
    color: COLORS.yellow,
    fontSize: 16,
    fontWeight: '900',
    width: 36,
  },
  boardWeek: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  boardTotal: {
    color: COLORS.green,
    fontSize: 18,
    fontWeight: '900',
  },
  liveNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 20,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
