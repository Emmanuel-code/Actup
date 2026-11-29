import { forwardRef } from 'react';
import type { ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme';
import {
  pickTopWords,
  RECAP_GUESSED_COUNT,
  RECAP_SKIPPED_COUNT,
} from '../game/clipStudio';
import type { RoundResult } from '../store/useGameStore';

/**
 * The shareable recap card: what the player sends to TikTok, WhatsApp,
 * Instagram, anywhere the share sheet reaches.
 *
 * Rendered visibly on the results screen (a preview of exactly what gets
 * shared) and captured to a PNG with react-native-view-shot when the
 * player taps "Share your round".
 *
 * Keep the layout self-contained and content-sized: the capture is a
 * snapshot of this view, so avoid flex-to-fill parents or screen-relative
 * sizing. `collapsable={false}` matters on Android — without it the view
 * can be optimised out of the native hierarchy and the capture comes back
 * blank.
 */
const RecapCard = forwardRef<ComponentRef<typeof View>, { result: RoundResult }>(
  function RecapCard({ result }, ref) {
    const top = pickTopWords(result.guessed, RECAP_GUESSED_COUNT);
    const stumped = result.skipped.slice(0, RECAP_SKIPPED_COUNT);

    return (
      <View ref={ref} style={styles.card} collapsable={false}>
        <Text style={styles.brand}>🎭 ACT UP</Text>
        <Text style={styles.score}>{result.score}</Text>
        <Text style={styles.scoreLabel}>
          {result.score === 1 ? 'word in 60 seconds' : 'words in 60 seconds'}
        </Text>
        <Text style={styles.deck}>{result.deckTitle}</Text>
        {top.length > 0 && (
          <Text style={styles.words}>✅ {top.join(' · ')}</Text>
        )}
        {stumped.length > 0 && (
          <Text style={styles.stumped}>
            😅 Still got us: {stumped.join(' · ')}
          </Text>
        )}
        <Text style={styles.cta}>Think you can beat me? Play Act Up!</Text>
      </View>
    );
  },
);

export default RecapCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderColor: COLORS.pink,
    borderRadius: 20,
    borderWidth: 2,
    paddingHorizontal: 20,
    paddingVertical: 20,
    alignItems: 'center',
  },
  brand: {
    color: COLORS.pink,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 4,
  },
  score: {
    color: COLORS.yellow,
    fontSize: 72,
    fontWeight: '900',
    lineHeight: 80,
    marginTop: 4,
  },
  scoreLabel: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  deck: {
    color: COLORS.muted,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 10,
    textTransform: 'uppercase',
  },
  words: {
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
  },
  stumped: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  cta: {
    color: COLORS.yellow,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 14,
  },
});
