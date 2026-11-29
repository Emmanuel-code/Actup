import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getCountry } from '../regions';
import { todayKey } from '../game/dailyWord';
import { streakLabel } from '../game/streak';
import { useDailyStore } from '../store/useDailyStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { COLORS } from '../theme';

export default function HomeScreen() {
  const router = useRouter();
  const continentId = useSettingsStore((s) => s.continentId);
  const countryId = useSettingsStore((s) => s.countryId);
  const country = getCountry(continentId, countryId);
  const streak = useDailyStore((s) => s.streak);
  const lastPlayedDate = useDailyStore((s) => s.lastPlayedDate);
  const lastDailyResult = useDailyStore((s) => s.lastDailyResult);
  const playedToday = lastPlayedDate === todayKey();

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>THE PARTY GAME</Text>
      <Text style={styles.title}>ACT{'\n'}UP</Text>
      <Text style={styles.tagline}>
        Phone on your forehead.{'\n'}Friends act it out. You shout the word.
      </Text>

      <Pressable
        style={[styles.button, styles.playButton]}
        onPress={() => router.push('/decks')}
      >
        <Text style={styles.playButtonText}>PLAY</Text>
      </Pressable>

      <Pressable style={styles.dailyCard} onPress={() => router.push('/daily')}>
        <Text style={styles.dailyLabel}>DAILY WORD</Text>
        <Text style={styles.dailyStatus}>
          {playedToday
            ? lastDailyResult === 'won'
              ? 'Got it ✓'
              : 'Played today — back tomorrow'
            : "Today's word — play it"}
        </Text>
        {streak > 0 && (
          <Text style={styles.dailyStreak}>{streakLabel(streak)}</Text>
        )}
      </Pressable>

      <Pressable style={styles.button} onPress={() => router.push('/store')}>
        <Text style={styles.buttonText}>Deck Store</Text>
      </Pressable>

      <Pressable
        style={styles.button}
        onPress={() => router.push('/ai-deck')}
      >
        <Text style={styles.buttonText}>✨ Create AI deck</Text>
      </Pressable>

      <Pressable
        style={styles.button}
        onPress={() => router.push('/how-to-play')}
      >
        <Text style={styles.buttonText}>How to play</Text>
      </Pressable>

      <Pressable
        style={styles.smallButton}
        onPress={() => router.push('/settings')}
      >
        <Text style={styles.smallButtonText}>Settings</Text>
      </Pressable>

      <Text style={styles.footer}>
        60 seconds · Shout it · Get it right
        {country ? ` · Playing from ${country.name}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 4,
    marginBottom: 8,
  },
  title: {
    color: COLORS.yellow,
    fontSize: 96,
    fontWeight: '900',
    lineHeight: 92,
    textAlign: 'center',
  },
  tagline: {
    color: COLORS.text,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 44,
  },
  button: {
    width: '100%',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
  },
  playButton: {
    backgroundColor: COLORS.yellow,
    borderColor: COLORS.yellow,
  },
  playButtonText: {
    color: COLORS.background,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  buttonText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  footer: {
    color: COLORS.muted,
    fontSize: 14,
    marginTop: 24,
    textAlign: 'center',
  },
  dailyCard: {
    width: '100%',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
  },
  dailyLabel: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 3,
  },
  dailyStatus: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 6,
    textAlign: 'center',
  },
  dailyStreak: {
    color: COLORS.muted,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  smallButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  smallButtonText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '700',
  },
});
