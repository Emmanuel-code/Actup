/**
 * Publish a deck to the community marketplace.
 *
 * Reached ONLY from the Store's marketplace section — no top-level
 * navigation, no Home button. Two sources: one of your AI decks, or a
 * hand-made list typed here (one word per line). Pick a title + a price
 * (Free, $0.99, $1.99, $4.99), publish, and the app opens the native
 * share sheet with the deck + its import code.
 *
 * On-device only: publishing saves the deck on this phone. There is no
 * server, no real money, and no payout yet — the marketplace screen
 * says so in one honest line.
 */
import { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  MARKETPLACE_PRICES,
  buildDeckShareText,
  validateMarketplaceDeck,
  type MarketplaceDeck,
} from '../game/marketplace';
import { languageLabel, type DeckLanguage } from '../game/languages';
import { logEvent } from '../analytics/events';
import {
  newMarketplaceDeckId,
  useCreatorStore,
} from '../store/useCreatorStore';
import { useAiDecksStore } from '../store/useAiDecksStore';
import { COLORS } from '../theme';

type Source = { kind: 'ai'; id: string } | { kind: 'handmade' };

const HANDMADE_LANGUAGES: DeckLanguage[] = ['en', 'tw', 'fr'];

export default function MarketplacePublishScreen() {
  const router = useRouter();
  const aiDecks = useAiDecksStore((s) => s.decks);
  const publishDeck = useCreatorStore((s) => s.publishDeck);

  const [source, setSource] = useState<Source>({ kind: 'handmade' });
  const [title, setTitle] = useState('');
  const [wordsText, setWordsText] = useState('');
  const [priceUsd, setPriceUsd] = useState(0);
  const [language, setLanguage] = useState<DeckLanguage>('en');
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const selectedAiDeck = useMemo(
    () =>
      source.kind === 'ai'
        ? aiDecks.find((d) => d.id === source.id)
        : undefined,
    [source, aiDecks],
  );

  const words = useMemo(
    () =>
      wordsText
        .split('\n')
        .map((w) => w.trim())
        .filter((w) => w.length > 0),
    [wordsText],
  );

  const publish = async () => {
    if (publishing) return;
    const deckTitle =
      source.kind === 'ai' ? (selectedAiDeck?.title ?? '') : title;
    const deckWords = source.kind === 'ai' ? (selectedAiDeck?.words ?? []) : words;
    const deckLanguage: DeckLanguage =
      source.kind === 'ai' ? 'en' : language;
    const validation = validateMarketplaceDeck(deckTitle, deckWords);
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    setPublishing(true);
    const deck: MarketplaceDeck = {
      id: newMarketplaceDeckId(),
      title: deckTitle.trim(),
      subtitle:
        source.kind === 'ai'
          ? `AI deck · ${deckWords.length} words`
          : `Hand-made · ${deckWords.length} words`,
      words: deckWords,
      language: deckLanguage,
      priceUsd,
      creator: 'You',
      source: 'published',
      createdAt: Date.now(),
    };
    publishDeck(deck);
    void logEvent('marketplace_deck_published', { deckId: deck.id });
    // Share the deck straight away: the import code is how it travels.
    try {
      await Share.share({ message: buildDeckShareText(deck) });
      void logEvent('marketplace_deck_shared', { deckId: deck.id });
    } catch {
      // Share sheet dismissed or unavailable — the deck is still
      // published; it can be shared later from the Store.
    }
    setPublishing(false);
    Alert.alert(
      'Published ✓',
      `"${deck.title}" is now in the Community Marketplace on this phone. Share its import code from the Store to pass it on.`,
      [{ text: 'Done', onPress: () => router.back() }],
    );
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Publish a deck</Text>
      <Text style={styles.subtitle}>
        Put your deck in the Community Marketplace. Free to publish —
        buyers pay once, you keep 70% (planned split, simulated for now —
        real payouts need a payout provider + a backend, see the Store).
      </Text>

      <Text style={styles.sectionLabel}>PICK A SOURCE</Text>
      <Pressable
        style={[
          styles.sourceButton,
          source.kind === 'handmade' && styles.sourceButtonActive,
        ]}
        onPress={() => setSource({ kind: 'handmade' })}
      >
        <Text
          style={[
            styles.sourceButtonText,
            source.kind === 'handmade' && styles.sourceButtonTextActive,
          ]}
        >
          ✏️ Hand-made list
        </Text>
      </Pressable>
      {aiDecks.length === 0 ? (
        <Text style={styles.hint}>
          No AI decks yet — create one from Home → Create AI deck, or type
          your list below.
        </Text>
      ) : (
        aiDecks.map((deck) => (
          <Pressable
            key={deck.id}
            style={[
              styles.sourceButton,
              source.kind === 'ai' &&
                source.id === deck.id &&
                styles.sourceButtonActive,
            ]}
            onPress={() => setSource({ kind: 'ai', id: deck.id })}
          >
            <Text
              style={[
                styles.sourceButtonText,
                source.kind === 'ai' &&
                  source.id === deck.id &&
                  styles.sourceButtonTextActive,
              ]}
            >
              ✨ {deck.title} · {deck.words.length} words
            </Text>
          </Pressable>
        ))
      )}

      {source.kind === 'handmade' && (
        <>
          <Text style={styles.sectionLabel}>TITLE</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Office Party"
            placeholderTextColor={COLORS.muted}
            value={title}
            onChangeText={setTitle}
            maxLength={60}
          />

          <Text style={styles.sectionLabel}>WORDS — ONE PER LINE</Text>
          <TextInput
            style={[styles.input, styles.wordsInput]}
            placeholder={'Dancing\nEating cake\nSinging karaoke'}
            placeholderTextColor={COLORS.muted}
            value={wordsText}
            onChangeText={setWordsText}
            multiline
            numberOfLines={8}
            textAlignVertical="top"
          />
          <Text style={styles.hint}>
            {words.length} words — at least 10, at most 100.
          </Text>

          <Text style={styles.sectionLabel}>LANGUAGE</Text>
          <View style={styles.chipRow}>
            {HANDMADE_LANGUAGES.map((lang) => (
              <Pressable
                key={lang}
                style={[
                  styles.chip,
                  language === lang && styles.chipActive,
                ]}
                onPress={() => setLanguage(lang)}
              >
                <Text
                  style={[
                    styles.chipText,
                    language === lang && styles.chipTextActive,
                  ]}
                >
                  {languageLabel(lang)}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Text style={styles.sectionLabel}>PRICE — ONE-TIME</Text>
      <View style={styles.chipRow}>
        {MARKETPLACE_PRICES.map((option) => (
          <Pressable
            key={option.label}
            style={[
              styles.chip,
              priceUsd === option.priceUsd && styles.chipActive,
            ]}
            onPress={() => setPriceUsd(option.priceUsd)}
          >
            <Text
              style={[
                styles.chipText,
                priceUsd === option.priceUsd && styles.chipTextActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {error && <Text style={styles.errorText}>{error}</Text>}

      <Pressable
        style={[styles.publishButton, publishing && styles.buttonDisabled]}
        disabled={publishing}
        onPress={() => void publish()}
      >
        <Text style={styles.publishButtonText}>
          {publishing ? 'Publishing…' : 'Publish to the marketplace'}
        </Text>
      </Pressable>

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
    marginTop: 20,
    marginBottom: 10,
  },
  sourceButton: {
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sourceButtonActive: {
    borderColor: COLORS.yellow,
  },
  sourceButtonText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sourceButtonTextActive: {
    color: COLORS.yellow,
  },
  hint: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    color: COLORS.text,
    fontSize: 17,
  },
  wordsInput: {
    minHeight: 160,
    lineHeight: 24,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chipActive: {
    borderColor: COLORS.yellow,
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '700',
  },
  chipTextActive: {
    color: COLORS.yellow,
  },
  errorText: {
    color: COLORS.red,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 14,
  },
  publishButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  publishButtonText: {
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
