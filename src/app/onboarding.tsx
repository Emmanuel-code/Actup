import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CONTINENTS, getContinent, type Continent } from '../regions';
import { useSettingsStore } from '../store/useSettingsStore';
import { COLORS } from '../theme';

type Step = 'continent' | 'country';

/**
 * First-launch onboarding: pick a continent, then a country.
 * The country sets the player's free home deck — Ghana picks Ghana
 * Edition free, Nigeria picks Nigeria Edition free, and so on.
 * Changeable later in Settings. Skippable: Everyday is free for everyone,
 * so nobody is ever locked out of playing.
 */
export default function OnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isChange = params.mode === 'change';
  const setRegion = useSettingsStore((s) => s.setRegion);
  const markOnboarded = useSettingsStore((s) => s.markOnboarded);

  const [step, setStep] = useState<Step>('continent');
  const [continent, setContinent] = useState<Continent | null>(null);

  const finish = (continentId: string, countryId: string) => {
    setRegion(continentId, countryId);
    markOnboarded();
    if (isChange) router.back();
    else router.replace('/');
  };

  const skip = () => {
    markOnboarded();
    if (isChange) router.back();
    else router.replace('/');
  };

  return (
    <View style={styles.container}>
      {step === 'continent' ? (
        <>
          <Text style={styles.kicker}>FIRST, WHERE ARE YOU FROM?</Text>
          <Text style={styles.title}>Pick your continent</Text>
          <Text style={styles.subtitle}>
            Your home deck is free — Ghana gets Ghana Edition, Nigeria gets
            Nigeria Edition, and so on.
          </Text>
          <FlatList
            data={CONTINENTS}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                style={styles.row}
                onPress={() => {
                  setContinent(item);
                  setStep('country');
                }}
              >
                <Text style={styles.rowText}>{item.name}</Text>
                <Text style={styles.rowArrow}>›</Text>
              </Pressable>
            )}
          />
        </>
      ) : (
        <>
          <Text style={styles.kicker}>THEN YOUR COUNTRY</Text>
          <Text style={styles.title}>{continent?.name}</Text>
          <Text style={styles.subtitle}>
            This unlocks your home deck for free.
          </Text>
          <FlatList
            data={continent?.countries ?? []}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <Pressable
                style={styles.row}
                onPress={() =>
                  finish(continent?.id ?? '', item.id)
                }
              >
                <Text style={styles.rowText}>{item.name}</Text>
                <Text style={styles.rowSub}>
                  {item.deckId ? 'Home deck free' : 'Deck coming soon'}
                </Text>
              </Pressable>
            )}
          />
          <Pressable
            onPress={() => {
              setContinent(null);
              setStep('continent');
            }}
          >
            <Text style={styles.backLink}>← Back to continents</Text>
          </Pressable>
        </>
      )}

      <Pressable onPress={skip}>
        <Text style={styles.skipLink}>
          {isChange ? 'Cancel' : 'Skip for now — Everyday is free'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
    paddingTop: 72,
    paddingBottom: 32,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 3,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
    marginTop: 8,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 8,
    marginBottom: 24,
  },
  list: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  rowText: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  rowSub: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '700',
  },
  rowArrow: {
    color: COLORS.muted,
    fontSize: 24,
    fontWeight: '800',
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
  skipLink: {
    color: COLORS.muted,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 24,
  },
});
