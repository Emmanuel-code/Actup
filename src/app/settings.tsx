import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { DEV_STORE_MODE, useShop } from '../iap/shop';
import {
  CELEBRATION_VOICES,
  CELEBRATION_VOICE_IDS,
  type CelebrationVoiceId,
} from '../game/celebrations';
import {
  clearEvents,
  EMPTY_STATS,
  getUsageStats,
  type UsageStats,
} from '../analytics/events';
import { getContinent, getCountry } from '../regions';
import { useAiDecksStore } from '../store/useAiDecksStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useShopStore } from '../store/useShopStore';
import { COLORS } from '../theme';

export default function SettingsScreen() {
  const router = useRouter();
  const continentId = useSettingsStore((s) => s.continentId);
  const countryId = useSettingsStore((s) => s.countryId);
  const kidsMode = useSettingsStore((s) => s.kidsMode);
  const setKidsMode = useSettingsStore((s) => s.setKidsMode);
  const celebrationVoice = useSettingsStore((s) => s.celebrationVoice);
  const setCelebrationVoice = useSettingsStore((s) => s.setCelebrationVoice);
  const resetForTesting = useShopStore((s) => s.resetForTesting);
  const { restore } = useShop();
  const apiKey = useAiDecksStore((s) => s.apiKey);
  const setApiKey = useAiDecksStore((s) => s.setApiKey);
  const freeAiDeckUsed = useAiDecksStore((s) => s.freeAiDeckUsed);
  const worldPass = useShopStore((s) => s.worldPass);

  // Usage stats live only on this phone — reload every time Settings opens.
  const [stats, setStats] = useState<UsageStats | null>(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void getUsageStats().then((loaded) => {
        if (!cancelled) setStats(loaded);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const clearStats = () => {
    Alert.alert(
      'Clear usage stats?',
      'This erases the on-device counts (games played, words guessed, decks used). It does not touch your decks, purchases, or settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            void clearEvents().then(() => setStats(EMPTY_STATS));
          },
        },
      ],
    );
  };

  const [keyInput, setKeyInput] = useState(apiKey ?? '');
  useEffect(() => {
    setKeyInput(apiKey ?? '');
  }, [apiKey]);

  const saveKey = () => {
    const trimmed = keyInput.trim();
    setApiKey(trimmed ? trimmed : null);
    Alert.alert(
      trimmed ? 'Key saved' : 'Key removed',
      trimmed
        ? 'Gemini will use this key to generate your AI decks.'
        : 'No key set — the generator will offer sample decks instead.',
    );
  };

  const clearKey = () => {
    Alert.alert(
      'Remove your Gemini key?',
      'AI decks will fall back to the bundled samples until you add a key again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => setApiKey(null),
        },
      ],
    );
  };

  const continent = getContinent(continentId);
  const country = getCountry(continentId, countryId);

  const resetDemoUnlocks = () => {
    Alert.alert(
      'Reset demo unlocks?',
      'This clears every deck unlocked in test mode on this phone, so purchase flows can be tested again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: resetForTesting },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
    >
      <Text style={styles.title}>Settings</Text>

      <Text style={styles.sectionLabel}>YOUR PLACE</Text>
      <View style={styles.card}>
        <Text style={styles.cardText}>
          {country
            ? `${country.name} · ${continent?.name ?? ''}`
            : 'Not set yet'}
        </Text>
        <Text style={styles.cardSub}>
          Your home deck is free — change country, change home deck.
        </Text>
        <Pressable
          style={styles.actionButton}
          onPress={() =>
            router.push({ pathname: '/onboarding', params: { mode: 'change' } })
          }
        >
          <Text style={styles.actionButtonText}>Change country</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionLabel}>KIDS &amp; FAMILY MODE</Text>
      <View style={styles.card}>
        <Text style={styles.cardSub}>
          Clean words only, and the word shows bigger on screen. The store
          and AI decks stay exactly as they are.
        </Text>
        <Pressable
          style={styles.actionButton}
          onPress={() => setKidsMode(!kidsMode)}
        >
          <Text style={styles.actionButtonText}>
            {kidsMode ? 'Kids mode: ON — tap to turn off' : 'Kids mode: OFF — tap to turn on'}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.sectionLabel}>CELEBRATION VOICE</Text>
      <View style={styles.card}>
        <Text style={styles.cardSub}>
          How the celebration sounds when you guess right — in every
          round, daily word and solo. The exact voice depends on your
          phone&apos;s text-to-speech voices; the pitch and speed always
          change.
        </Text>
        <View style={styles.voiceRow}>
          {CELEBRATION_VOICE_IDS.map((id: CelebrationVoiceId) => (
            <Pressable
              key={id}
              style={[
                styles.voiceOption,
                celebrationVoice === id && styles.voiceOptionSelected,
              ]}
              onPress={() => setCelebrationVoice(id)}
            >
              <Text
                style={[
                  styles.voiceOptionText,
                  celebrationVoice === id && styles.voiceOptionTextSelected,
                ]}
              >
                {CELEBRATION_VOICES[id].label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.cardSub}>
          {CELEBRATION_VOICES[celebrationVoice].description}
        </Text>
      </View>

      <Text style={styles.sectionLabel}>PURCHASES</Text>
      <View style={styles.card}>
        <Text style={styles.cardSub}>
          Got a new phone or reinstalled? Restore brings your decks back.
        </Text>
        <Pressable style={styles.actionButton} onPress={() => void restore()}>
          <Text style={styles.actionButtonText}>Restore purchases</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionLabel}>AI DECKS</Text>
      <View style={styles.card}>
        <Text style={styles.cardSub}>
          AI decks are made with Google Gemini, using your own free key.
          Get one at Google AI Studio (aistudio.google.com) — the key stays
          on this phone and is only used to generate your decks.
        </Text>
        <TextInput
          style={styles.keyInput}
          placeholder="Paste your Gemini API key"
          placeholderTextColor={COLORS.muted}
          value={keyInput}
          onChangeText={setKeyInput}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={styles.actionButton} onPress={saveKey}>
          <Text style={styles.actionButtonText}>
            {apiKey ? 'Update key' : 'Save key'}
          </Text>
        </Pressable>
        {apiKey && (
          <Pressable
            style={[styles.actionButton, styles.dangerButton]}
            onPress={clearKey}
          >
            <Text style={styles.actionButtonText}>Remove key</Text>
          </Pressable>
        )}
        <Text style={styles.cardSub}>
          {worldPass
            ? 'World Pass ✓ — unlimited AI decks.'
            : freeAiDeckUsed
              ? 'Your free AI deck is used — World Pass unlocks unlimited AI decks.'
              : 'Your first AI deck is free.'}
        </Text>
      </View>

      <Text style={styles.sectionLabel}>USAGE STATS (ON-DEVICE ONLY)</Text>
      <View style={styles.card}>
        <Text style={styles.cardSub}>
          These counts never leave this phone — no account, no tracking,
          no words or audio. They are just your own totals.
        </Text>
        <Text style={styles.statRow}>
          Games played: {stats ? stats.gamesPlayed : '…'}
        </Text>
        <Text style={styles.statRow}>
          Total words guessed: {stats ? stats.totalWordsGuessed : '…'}
        </Text>
        <Text style={styles.statRow}>
          Decks used: {stats ? stats.decksUsed.length : '…'}
        </Text>
        <Text style={styles.statRow}>
          Daily words played: {stats ? stats.dailyPlayed : '…'}
          {stats && stats.dailyWins > 0 ? ` (${stats.dailyWins} won)` : ''}
        </Text>
        <Text style={styles.statRow}>
          Solo rounds: {stats ? stats.soloGamesPlayed : '…'}
        </Text>
        <Pressable
          style={[styles.actionButton, styles.dangerButton]}
          onPress={clearStats}
        >
          <Text style={styles.actionButtonText}>Clear usage stats</Text>
        </Pressable>
      </View>

      {DEV_STORE_MODE && (
        <>
          <Text style={styles.sectionLabel}>TEST MODE (DEV)</Text>
          <View style={styles.card}>
            <Text style={styles.cardSub}>
              The store is in test mode: buys are simulated and no real
              money moves. Clear the test unlocks before release testing.
            </Text>
            <Pressable
              style={[styles.actionButton, styles.dangerButton]}
              onPress={resetDemoUnlocks}
            >
              <Text style={styles.actionButtonText}>
                Reset demo unlocks
              </Text>
            </Pressable>
          </View>
        </>
      )}

      <Text style={styles.footer}>Act Up · v1.0.0 · Septnova</Text>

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
    flexGrow: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 32,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
    marginBottom: 24,
  },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
    marginTop: 16,
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 18,
  },
  cardText: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  cardSub: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  statRow: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  voiceRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  voiceOption: {
    flex: 1,
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  voiceOptionSelected: {
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.yellow,
  },
  voiceOptionText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  voiceOptionTextSelected: {
    color: COLORS.background,
  },
  actionButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  keyInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15,
    marginTop: 14,
  },
  dangerButton: {
    backgroundColor: COLORS.red,
  },
  actionButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
  },
  footer: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 32,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
