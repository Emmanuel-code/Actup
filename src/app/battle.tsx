/**
 * Battle mode — two teams head-to-head, pass-and-play (Phase 7).
 *
 * One screen for the whole battle: name the teams, Team A plays a
 * round, Team B plays the SAME words in the SAME order, then the
 * results compare them. The rounds themselves reuse the game screen
 * (/game with mode=battle + a shared seed) — this screen never
 * re-implements the round.
 *
 * Fairness: both rounds draw from one seeded shuffle of the Everyday
 * deck (src/game/battle.ts + src/game/queue.ts buildBattleQueue).
 * The seed is generated once when the battle starts and shared by both
 * teams. Most correct words wins; a tie on correct goes to the team
 * that skipped fewer words; a tie on both is a draw (both rounds are
 * the same fixed 60 seconds, so time cannot separate them).
 *
 * Entry: "Battle mode" on the Events screen. No backend, no online
 * opponents — the other team is in the room, passing the same phone.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getDeck } from '../decks/registry';
import { logEvent } from '../analytics/events';
import {
  battleWinnerLabel,
  decideBattleWinner,
  newBattleSeed,
  type BattleTeam,
} from '../game/battle';
import { useBattleStore } from '../store/useBattleStore';
import { COLORS } from '../theme';

/** The battle deck: Everyday — free for everyone, no purchase needed. */
const BATTLE_DECK_ID = 'everyday';

export default function BattleScreen() {
  const router = useRouter();
  const teamAName = useBattleStore((s) => s.teamAName);
  const teamBName = useBattleStore((s) => s.teamBName);
  const deckId = useBattleStore((s) => s.deckId);
  const seed = useBattleStore((s) => s.seed);
  const startedAt = useBattleStore((s) => s.startedAt);
  const teamA = useBattleStore((s) => s.teamA);
  const teamB = useBattleStore((s) => s.teamB);
  const startBattle = useBattleStore((s) => s.startBattle);
  const resetBattle = useBattleStore((s) => s.resetBattle);

  const [nameA, setNameA] = useState(teamAName);
  const [nameB, setNameB] = useState(teamBName);
  const loggedBattleRef = useRef<number | null>(null);

  const battleRunning = startedAt !== null && seed !== '';
  const bothDone = battleRunning && teamA !== null && teamB !== null;

  // Log the finished battle once — when both teams have played.
  useEffect(() => {
    if (bothDone && startedAt !== null && loggedBattleRef.current !== startedAt) {
      loggedBattleRef.current = startedAt;
      void logEvent('battle_completed', { deckId });
    }
  }, [bothDone, startedAt, deckId]);

  const beginBattle = () => {
    void logEvent('battle_started', { deckId: BATTLE_DECK_ID });
    startBattle(nameA, nameB, BATTLE_DECK_ID, newBattleSeed());
  };

  const playTeamRound = (team: BattleTeam) => {
    router.push({
      pathname: '/game',
      params: {
        deckId,
        mode: 'battle',
        battleTeam: team,
        battleSeed: seed,
      },
    });
  };

  const winner = bothDone && teamA && teamB
    ? decideBattleWinner(teamA, teamB)
    : null;

  // --- Setup: name the teams, one primary action. ---
  if (!battleRunning) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Battle mode</Text>
        <Text style={styles.subtitle}>
          Two teams, same words, same order. Team A plays a 60-second
          round on the {getDeck(BATTLE_DECK_ID).title} deck, then Team B
          plays the identical list. Most correct wins — a tie goes to the
          team that skipped fewer words.
        </Text>
        <Text style={styles.label}>TEAM A</Text>
        <TextInput
          style={styles.input}
          value={nameA}
          onChangeText={setNameA}
          placeholder="Team A"
          placeholderTextColor={COLORS.muted}
          maxLength={30}
        />
        <Text style={styles.label}>TEAM B</Text>
        <TextInput
          style={styles.input}
          value={nameB}
          onChangeText={setNameB}
          placeholder="Team B"
          placeholderTextColor={COLORS.muted}
          maxLength={30}
        />
        <Pressable style={styles.primaryButton} onPress={beginBattle}>
          <Text style={styles.primaryButtonText}>
            Start battle — {nameA.trim() || 'Team A'} first
          </Text>
        </Pressable>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backLink}>← Back to Events</Text>
        </Pressable>
      </View>
    );
  }

  // --- Results: both teams played. ---
  if (bothDone && teamA && teamB && winner !== null) {
    return (
      <View style={styles.container}>
        <Text style={styles.kicker}>BATTLE OVER</Text>
        <Text style={styles.title}>
          {battleWinnerLabel(winner, teamAName, teamBName)}
        </Text>
        <Text style={styles.subtitle}>
          Same words, same order — the fair fight. A tie on correct goes
          to the team that skipped fewer words.
        </Text>
        {(
          [
            { name: teamAName, result: teamA },
            { name: teamBName, result: teamB },
          ] as const
        ).map(({ name, result }) => (
          <View key={name} style={styles.resultCard}>
            <Text style={styles.resultName}>{name}</Text>
            <Text style={styles.resultScore}>{result.correct} correct</Text>
            <Text style={styles.resultMeta}>
              Skipped {result.skipped}
              {result.guessed.length > 0
                ? ` · Got: ${result.guessed.join(', ')}`
                : ''}
            </Text>
          </View>
        ))}
        <Pressable
          style={styles.primaryButton}
          onPress={() => {
            resetBattle();
            setNameA('Team A');
            setNameB('Team B');
          }}
        >
          <Text style={styles.primaryButtonText}>Battle again</Text>
        </Pressable>
        <Pressable onPress={() => router.replace('/events')}>
          <Text style={styles.backLink}>← Back to Events</Text>
        </Pressable>
      </View>
    );
  }

  // --- Mid-battle: one team played, the other is up. ---
  const nextTeam: BattleTeam = teamA === null ? 'A' : 'B';
  const nextName = nextTeam === 'A' ? teamAName : teamBName;
  const doneName = teamA !== null ? teamAName : teamBName;
  const doneResult = teamA ?? teamB;
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Battle mode</Text>
      <Text style={styles.subtitle}>
        {doneResult !== null
          ? `${doneName} scored ${doneResult.correct} correct. Now ${nextName} plays the SAME words in the SAME order — pass the phone.`
          : `${nextName} — you are up first. Phone on your forehead, friends act it out.`}
      </Text>
      <View style={styles.turnCard}>
        <Text style={styles.turnLabel}>
          {nextTeam === 'A' ? 'TEAM A' : 'TEAM B'} · YOUR TURN
        </Text>
        <Text style={styles.turnName}>{nextName}</Text>
        <Text style={styles.turnMeta}>
          {getDeck(deckId).title} deck · 60 seconds · same list as{' '}
          {nextTeam === 'A' ? 'nobody yet — you set the bar' : doneName}
        </Text>
      </View>
      <Pressable
        style={styles.primaryButton}
        onPress={() => playTeamRound(nextTeam)}
      >
        <Text style={styles.primaryButtonText}>
          Start {nextName}&apos;s round
        </Text>
      </Pressable>
      <Pressable onPress={resetBattle}>
        <Text style={styles.backLink}>Cancel battle</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 24,
  },
  label: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 12,
    marginBottom: 8,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 18,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 28,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  turnCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  turnLabel: {
    color: COLORS.pink,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
  turnName: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '900',
    marginTop: 8,
  },
  turnMeta: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  resultCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  resultName: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  resultScore: {
    color: COLORS.yellow,
    fontSize: 28,
    fontWeight: '900',
    marginTop: 4,
  },
  resultMeta: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
