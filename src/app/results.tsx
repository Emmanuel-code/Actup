import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useGameStore } from '../store/useGameStore';
import { COLORS } from '../theme';
import RecapCard from '../components/RecapCard';
import { shareRecapImage, shareRecapText } from '../game/clipStudio';

export default function ResultsScreen() {
  const router = useRouter();
  const lastResult = useGameStore((s) => s.lastResult);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  if (!lastResult) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>No round yet</Text>
        <Text style={styles.subtitle}>Play a round first — then the score lands here.</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.replace('/decks')}
        >
          <Text style={styles.primaryButtonText}>Pick a deck</Text>
        </Pressable>
      </View>
    );
  }

  const playAgain = () => {
    router.replace({
      pathname: '/game',
      params: { deckId: lastResult.deckId },
    });
  };

  // Clip Studio v1: share the round as an image of the recap card; if the
  // capture or the file share fails, fall back to the text recap. Either
  // way the player lands in the native share sheet — TikTok, WhatsApp,
  // Instagram, wherever. No auto-posting: the player picks the app.
  const shareRound = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const sharedAsImage = await shareRecapImage(cardRef);
      if (!sharedAsImage) await shareRecapText(lastResult);
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.kicker}>TIME UP · {lastResult.deckTitle}</Text>
      <Text style={styles.score}>{lastResult.score}</Text>
      <Text style={styles.scoreLabel}>
        {lastResult.score === 1 ? 'word guessed' : 'words guessed'}
      </Text>

      {lastResult.guessed.length > 0 && (
        <>
          <Text style={styles.listTitle}>You got these right</Text>
          <FlatList
            data={lastResult.guessed}
            keyExtractor={(word, index) => `${word}-${index}`}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <View style={styles.wordRow}>
                <Text style={styles.wordCheck}>✓</Text>
                <Text style={styles.wordText}>{item}</Text>
              </View>
            )}
          />
        </>
      )}

      {lastResult.skipped.length > 0 && (
        <Text style={styles.skippedNote}>
          Skipped: {lastResult.skipped.join(', ')}
        </Text>
      )}

      <Text style={styles.cardLabel}>YOUR SHARE CARD</Text>
      <RecapCard ref={cardRef} result={lastResult} />

      <Pressable style={styles.primaryButton} onPress={playAgain}>
        <Text style={styles.primaryButtonText}>Play again</Text>
      </Pressable>
      <Pressable
        style={styles.shareButton}
        onPress={shareRound}
        disabled={sharing}
      >
        <Text style={styles.shareButtonText}>
          {sharing ? 'Sharing…' : 'Share your round'}
        </Text>
      </Pressable>
      <Text style={styles.tiktokTip}>
        🎬 TikTok tip: start your phone’s screen recording before the next
        round to capture the acting on video.
      </Text>
      <Pressable
        style={styles.secondaryButton}
        onPress={() => router.replace('/decks')}
      >
        <Text style={styles.secondaryButtonText}>Change deck</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/')}>
        <Text style={styles.backLink}>← Home</Text>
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
  center: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  kicker: {
    color: COLORS.pink,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
  },
  score: {
    color: COLORS.yellow,
    fontSize: 96,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 104,
    marginTop: 8,
  },
  scoreLabel: {
    color: COLORS.text,
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 24,
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
  },
  listTitle: {
    color: COLORS.muted,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
  },
  list: {
    gap: 6,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  wordCheck: {
    color: COLORS.green,
    fontSize: 16,
    fontWeight: '900',
    marginRight: 10,
  },
  wordText: {
    color: COLORS.text,
    fontSize: 16,
  },
  skippedNote: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 16,
  },
  cardLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 24,
    marginBottom: 8,
  },
  shareButton: {
    borderWidth: 2,
    borderColor: COLORS.pink,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  shareButtonText: {
    color: COLORS.pink,
    fontSize: 18,
    fontWeight: '800',
  },
  tiktokTip: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 12,
  },
  primaryButton: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryButtonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  secondaryButton: {
    borderWidth: 2,
    borderColor: COLORS.cardBorder,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryButtonText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 18,
  },
});
