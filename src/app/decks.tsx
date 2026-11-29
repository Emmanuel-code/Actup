import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { DECKS, type DeckMeta } from '../decks/registry';
import { languageLabel } from '../game/languages';
import { teamPackLabel } from '../game/teamPacks';
import {
  creatorLabel,
  isCreatorDeckExpired,
  limitedLabel,
} from '../game/creatorDecks';
import { isDeckUnlockedFor } from '../iap/shop';
import {
  useAiDecksStore,
  type AiDeck,
} from '../store/useAiDecksStore';
import { useGameStore } from '../store/useGameStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useShopStore } from '../store/useShopStore';
import { COLORS } from '../theme';

export default function DecksScreen() {
  const router = useRouter();
  const selectDeck = useGameStore((s) => s.selectDeck);
  const countryId = useSettingsStore((s) => s.countryId);
  const ownedProductIds = useShopStore((s) => s.ownedProductIds);
  const worldPass = useShopStore((s) => s.worldPass);
  const aiDecks = useAiDecksStore((s) => s.decks);
  const removeAiDeck = useAiDecksStore((s) => s.removeDeck);

  const playDeck = (deck: DeckMeta) => {
    selectDeck(deck.id);
    router.push({ pathname: '/game', params: { deckId: deck.id } });
  };

  // Hum-it (Extras): the ONE entry point — on the song deck's own card,
  // never a top-level button. Friends hum the song, the player shouts
  // the title; the round reuses the game screen with mode=humit.
  const playHumIt = (deck: DeckMeta) => {
    selectDeck(deck.id);
    router.push({
      pathname: '/game',
      params: { deckId: deck.id, mode: 'humit' },
    });
  };

  const playAiDeck = (deck: AiDeck) => {
    selectDeck(deck.id);
    router.push({ pathname: '/game', params: { deckId: deck.id } });
  };

  const confirmDeleteAiDeck = (deck: AiDeck) => {
    Alert.alert(
      `Delete "${deck.title}"?`,
      'This removes the deck from this phone. You can always generate it again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeAiDeck(deck.id),
        },
      ],
    );
  };

  const aiHeader = (
    <View style={styles.aiSection}>
      <Pressable
        style={styles.aiCreateButton}
        onPress={() => router.push('/ai-deck')}
      >
        <Text style={styles.aiCreateButtonText}>✨ Create AI deck</Text>
      </Pressable>
      {aiDecks.length > 0 && (
        <>
          <Text style={styles.sectionLabel}>YOUR AI DECKS</Text>
          {aiDecks.map((deck) => (
            <View key={deck.id} style={styles.card}>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>✨ {deck.title}</Text>
                <Text style={styles.cardSubtitle}>
                  {deck.source === 'sample' ? 'Sample AI deck' : 'AI deck'}
                  {' · '}
                  {deck.topic}
                </Text>
                <Text style={styles.cardMeta}>
                  {deck.words.length} words · Free
                </Text>
              </View>
              <Pressable
                style={styles.playButton}
                onPress={() => playAiDeck(deck)}
              >
                <Text style={styles.playButtonText}>PLAY</Text>
              </Pressable>
              <Pressable
                style={styles.deleteButton}
                onPress={() => confirmDeleteAiDeck(deck)}
              >
                <Text style={styles.deleteButtonText}>✕</Text>
              </Pressable>
            </View>
          ))}
        </>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Pick a deck</Text>
      <Text style={styles.subtitle}>
        Everyday is free for everyone. Your home deck is free for you — more
        decks live in the store. Or create your own with AI.
      </Text>

      {/* Solo + Events + TV sit side by side: one row, three doors.
          Events is the ONLY entry point for the weekly tournament and
          battle mode (Phase 7); TV mode is the ONLY entry point for
          the big-word display (Phase 8). This row gains no more
          buttons — it is the mode-select home, and three is the last. */}
      <View style={styles.modeRow}>
        <Pressable
          style={[styles.soloButton, styles.modeButton]}
          onPress={() => router.push('/solo')}
        >
          <Text style={styles.soloButtonText}>
            Play solo — the AI gives the clues
          </Text>
        </Pressable>
        <Pressable
          style={[styles.eventsButton, styles.modeButton]}
          onPress={() => router.push('/events')}
        >
          <Text style={styles.eventsButtonText}>🏆 Events</Text>
        </Pressable>
        <Pressable
          style={[styles.tvButton, styles.modeButton]}
          onPress={() => router.push('/tv')}
        >
          <Text style={styles.tvButtonText}>📺 TV mode</Text>
        </Pressable>
      </View>

      <FlatList
        data={DECKS}
        keyExtractor={(deck) => deck.id}
        ListHeaderComponent={aiHeader}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const unlocked = isDeckUnlockedFor(
            item,
            countryId,
            ownedProductIds,
            worldPass,
          );
          const isHomeDeck =
            !!item.countryId && item.countryId === countryId;
          const expired = isCreatorDeckExpired(item);
          // Creator decks show who made them + their limited window.
          // An expired limited deck you own stays playable ("yours to
          // keep"); one you never owned shows as ended, not buyable.
          const creatorText = item.creator
            ? ` · ${creatorLabel(item.creator)}`
            : '';
          const teamPackText = teamPackLabel(item)
            ? ` · ${teamPackLabel(item)}`
            : '';
          const limitedText = item.limitedUntil
            ? expired
              ? unlocked
                ? ' · Limited time ended · yours to keep'
                : ' · Limited time ended'
              : ` · ${limitedLabel(item.limitedUntil)}`
            : '';

          return (
            <View
              style={[
                styles.card,
                !unlocked && item.comingSoon && styles.cardLocked,
              ]}
            >
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSubtitle}>{item.subtitle}</Text>
                <Text style={styles.cardMeta}>
                  {item.comingSoon
                    ? 'Coming soon'
                    : expired && !unlocked
                      ? 'Limited time ended'
                      : unlocked
                        ? isHomeDeck
                          ? 'Your home deck · Free'
                          : `${item.words.length} words · Free`
                        : `${item.words.length} words · ${item.price ?? ''}`}
                  {item.language && item.language !== 'en'
                    ? ` · ${languageLabel(item.language)}`
                    : ''}
                  {creatorText}
                  {teamPackText}
                  {limitedText}
                </Text>
                {/* Hum-it lives on the song deck's card, and only there:
                    90s Hits now, Music when its words land (coming-soon
                    decks show SOON, not this). Locked decks go to the
                    Store — hum-it is a play style for a deck you own. */}
                {item.songDeck && !item.comingSoon && (
                  <Pressable
                    onPress={() =>
                      unlocked ? playHumIt(item) : router.push('/store')
                    }
                  >
                    <Text style={styles.humItLink}>
                      🎵 Hum it — friends hum, you guess the song
                    </Text>
                  </Pressable>
                )}
              </View>
              {item.comingSoon ? (
                <View style={styles.lockedBadge}>
                  <Text style={styles.lockedBadgeText}>SOON</Text>
                </View>
              ) : expired && !unlocked ? (
                <View style={styles.lockedBadge}>
                  <Text style={styles.lockedBadgeText}>ENDED</Text>
                </View>
              ) : unlocked ? (
                <Pressable
                  style={styles.playButton}
                  onPress={() => playDeck(item)}
                >
                  <Text style={styles.playButtonText}>PLAY</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={styles.getButton}
                  onPress={() => router.push('/store')}
                >
                  <Text style={styles.getButtonText}>
                    GET · {item.price ?? ''}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        }}
      />

      <Pressable
        style={styles.storeButton}
        onPress={() => router.push('/store')}
      >
        <Text style={styles.storeButtonText}>Deck Store</Text>
      </Pressable>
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
  title: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    marginTop: 6,
    marginBottom: 16,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  modeButton: {
    flex: 1,
  },
  eventsButton: {
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  eventsButtonText: {
    color: COLORS.yellow,
    fontSize: 15,
    fontWeight: '800',
  },
  tvButton: {
    borderWidth: 2,
    borderColor: COLORS.green,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  tvButtonText: {
    color: COLORS.green,
    fontSize: 15,
    fontWeight: '800',
  },
  soloButton: {
    borderWidth: 2,
    borderColor: COLORS.pink,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  soloButtonText: {
    color: COLORS.pink,
    fontSize: 15,
    fontWeight: '800',
  },
  list: {
    gap: 12,
  },
  aiSection: {
    gap: 12,
    marginBottom: 4,
  },
  aiCreateButton: {
    borderWidth: 2,
    borderColor: COLORS.yellow,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  aiCreateButtonText: {
    color: COLORS.yellow,
    fontSize: 18,
    fontWeight: '800',
  },
  sectionLabel: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 8,
  },
  deleteButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginLeft: 4,
  },
  deleteButtonText: {
    color: COLORS.muted,
    fontSize: 17,
    fontWeight: '800',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    padding: 18,
  },
  cardLocked: {
    opacity: 0.55,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: COLORS.muted,
    fontSize: 14,
    marginTop: 2,
  },
  cardMeta: {
    color: COLORS.yellow,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  humItLink: {
    color: COLORS.pink,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 8,
  },
  playButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  playButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  getButton: {
    backgroundColor: COLORS.card,
    borderWidth: 2,
    borderColor: COLORS.yellow,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  getButtonText: {
    color: COLORS.yellow,
    fontSize: 14,
    fontWeight: '900',
  },
  lockedBadge: {
    borderWidth: 1,
    borderColor: COLORS.muted,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  lockedBadgeText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  storeButton: {
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  storeButtonText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
});
