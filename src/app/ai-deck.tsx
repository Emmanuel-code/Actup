import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  buildAiDeck,
  canCreateAiDeck,
  generateAiDeckWords,
  type GeneratedDeck,
} from '../ai/deckGenerator';
import { AI_DECK_MIN_WORDS } from '../ai/gemini';
import { SAMPLE_AI_DECKS } from '../ai/sampleDecks';
import { useAiDecksStore } from '../store/useAiDecksStore';
import { useShopStore } from '../store/useShopStore';
import { logEvent } from '../analytics/events';
import { COLORS } from '../theme';

/**
 * Create an AI deck: type any topic, get a playable deck.
 *
 * Generation is a World Pass perk — free players get exactly one AI
 * deck as a taste. With a Gemini API key (Settings) the words come from
 * Gemini; without one, the bundled sample decks stand in so the flow
 * works with no key and no network. Saved decks stay playable even if a
 * subscription later lapses — only creating new ones is gated.
 */
export default function AiDeckScreen() {
  const router = useRouter();
  const worldPass = useShopStore((s) => s.worldPass);
  const apiKey = useAiDecksStore((s) => s.apiKey);
  const freeAiDeckUsed = useAiDecksStore((s) => s.freeAiDeckUsed);
  const addDeck = useAiDecksStore((s) => s.addDeck);
  const markFreeAiDeckUsed = useAiDecksStore((s) => s.markFreeAiDeckUsed);

  const [topic, setTopic] = useState('');
  const [generating, setGenerating] = useState(false);
  const [words, setWords] = useState<string[] | null>(null);
  const [source, setSource] = useState<GeneratedDeck['source'] | null>(null);
  const [sampleTopic, setSampleTopic] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canCreate = canCreateAiDeck(worldPass, freeAiDeckUsed);

  const runGenerate = async (topicToUse: string) => {
    if (!canCreate || generating) return;
    setError(null);
    setGenerating(true);
    try {
      const generated = await generateAiDeckWords(topicToUse, apiKey);
      setTopic(topicToUse);
      setWords(generated.words);
      setSource(generated.source);
      setSampleTopic(generated.sampleTopic ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong — try again.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const removeWord = (index: number) => {
    setWords((current) =>
      current ? current.filter((_, i) => i !== index) : current,
    );
  };

  const saveDeck = () => {
    if (!words || words.length < AI_DECK_MIN_WORDS) {
      setError(
        `Keep at least ${AI_DECK_MIN_WORDS} words to save — tap ✕ on the ones you do not want, but leave ${AI_DECK_MIN_WORDS} or more.`,
      );
      return;
    }
    const deck = buildAiDeck(topic, {
      words,
      source: source ?? 'sample',
      sampleTopic: sampleTopic ?? undefined,
    });
    addDeck(deck);
    if (!worldPass) markFreeAiDeckUsed();
    // On-device stats only — the source (gemini/sample), never the topic or words.
    void logEvent('ai_deck_generated', { source: source ?? 'sample' });
    router.replace('/decks');
  };

  const header = (
    <View>
      <Text style={styles.title}>✨ Create AI deck</Text>
      <Text style={styles.subtitle}>
        Type any topic — a wedding, a team, a TV show, your friend — and
        get a deck of words to act out.
      </Text>

      {!canCreate ? (
        <View style={styles.gateCard}>
          <Text style={styles.gateTitle}>AI decks are a World Pass perk</Text>
          <Text style={styles.gateText}>
            You have used your one free AI deck. Subscribe to World Pass to
            keep creating decks on any topic — every new pack is included
            while you are subscribed.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => router.push('/store')}
          >
            <Text style={styles.primaryButtonText}>Get World Pass</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {worldPass ? (
            <Text style={styles.perkNote}>World Pass ✓ — unlimited AI decks</Text>
          ) : (
            <Text style={styles.perkNote}>
              Your first AI deck is free — after that, World Pass unlocks
              unlimited AI decks.
            </Text>
          )}

          <TextInput
            style={styles.input}
            placeholder="e.g. Ghanaian wedding"
            placeholderTextColor={COLORS.muted}
            value={topic}
            onChangeText={setTopic}
            editable={!generating}
            returnKeyType="done"
            onSubmitEditing={() => void runGenerate(topic)}
          />

          <Pressable
            style={[
              styles.primaryButton,
              (generating || !topic.trim()) && styles.buttonDisabled,
            ]}
            disabled={generating || !topic.trim()}
            onPress={() => void runGenerate(topic)}
          >
            {generating ? (
              <ActivityIndicator color={COLORS.background} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {apiKey ? 'Generate with AI' : 'Generate (sample)'}
              </Text>
            )}
          </Pressable>

          {generating && (
            <Text style={styles.generatingNote}>
              {apiKey
                ? 'Asking Gemini for your words…'
                : 'Loading your sample deck…'}
            </Text>
          )}

          {!apiKey && (
            <View style={styles.sampleBox}>
              <Text style={styles.sampleTitle}>
                No Gemini key set — try a sample
              </Text>
              <Text style={styles.sampleText}>
                Samples play exactly like AI decks. Add your free Gemini key
                in Settings to generate any topic you like.
              </Text>
              <View style={styles.chipRow}>
                {SAMPLE_AI_DECKS.map((sample) => (
                  <Pressable
                    key={sample.topic}
                    style={styles.chip}
                    disabled={generating}
                    onPress={() => void runGenerate(sample.topic)}
                  >
                    <Text style={styles.chipText}>{sample.topic}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      {words !== null && (
        <View style={styles.previewHead}>
          <Text style={styles.previewTitle}>
            {source === 'sample'
              ? `Sample deck · ${sampleTopic ?? 'AI deck'}`
              : `AI deck · ${topic}`}
          </Text>
          <Text style={styles.previewSub}>
            {words.length} words — tap ✕ to remove any you do not want.
          </Text>
        </View>
      )}
    </View>
  );

  const footer =
    words !== null ? (
      <View style={styles.footer}>
        <Pressable
          style={[
            styles.primaryButton,
            words.length < AI_DECK_MIN_WORDS && styles.buttonDisabled,
          ]}
          disabled={words.length < AI_DECK_MIN_WORDS}
          onPress={saveDeck}
        >
          <Text style={styles.primaryButtonText}>
            Save deck · {words.length} words
          </Text>
        </Pressable>
        <Text style={styles.footerNote}>
          Saved decks stay playable forever — even if World Pass lapses.
          Only creating new ones needs the pass.
        </Text>
      </View>
    ) : null;

  return (
    <View style={styles.container}>
      <FlatList
        data={words ?? []}
        keyExtractor={(word, index) => `${word}-${index}`}
        ListHeaderComponent={header}
        ListFooterComponent={footer ?? undefined}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <View style={styles.wordRow}>
            <Text style={styles.wordText}>{item}</Text>
            <Pressable
              style={styles.removeButton}
              onPress={() => removeWord(index)}
            >
              <Text style={styles.removeButtonText}>✕</Text>
            </Pressable>
          </View>
        )}
      />
      <Pressable onPress={() => router.back()}>
        <Text style={styles.backLink}>← Back</Text>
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
  list: {
    gap: 10,
    paddingBottom: 16,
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
  perkNote: {
    color: COLORS.yellow,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    color: COLORS.text,
    fontSize: 18,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 14,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  generatingNote: {
    color: COLORS.muted,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 12,
  },
  sampleBox: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 16,
    marginTop: 16,
  },
  sampleTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sampleText: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.yellow,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    color: COLORS.yellow,
    fontSize: 14,
    fontWeight: '700',
  },
  gateCard: {
    backgroundColor: COLORS.card,
    borderWidth: 2,
    borderColor: COLORS.yellow,
    borderRadius: 16,
    padding: 18,
  },
  gateTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  gateText: {
    color: COLORS.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 14,
  },
  previewHead: {
    marginTop: 24,
    marginBottom: 6,
  },
  previewTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  previewSub: {
    color: COLORS.muted,
    fontSize: 14,
    marginTop: 4,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  wordText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 17,
  },
  removeButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  removeButtonText: {
    color: COLORS.muted,
    fontSize: 17,
    fontWeight: '800',
  },
  footer: {
    marginTop: 16,
  },
  footerNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 12,
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 12,
  },
});
