import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import ConfettiCannon from 'react-native-confetti-cannon';
import { COLORS } from '../theme';

type Props = {
  phrase: string;
  /** Change this to re-fire the confetti burst. */
  burstKey: number;
};

/** Full-screen confetti + big celebration text. Shown for ~1.2s per correct guess. */
export default function CelebrationOverlay({ phrase, burstKey }: Props) {
  const { width } = useWindowDimensions();

  return (
    <View style={styles.overlay} pointerEvents="none">
      <ConfettiCannon
        key={burstKey}
        count={160}
        origin={{ x: width / 2, y: -10 }}
        autoStart
        fadeOut
        explosionSpeed={350}
        fallSpeed={2600}
        colors={[COLORS.yellow, COLORS.pink, COLORS.green, '#4D96FF', '#FFFFFF']}
      />
      <View style={styles.textWrap}>
        <Text style={styles.phrase}>{phrase}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    backgroundColor: 'rgba(23, 16, 43, 0.85)',
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 20,
  },
  phrase: {
    color: COLORS.yellow,
    fontSize: 34,
    fontWeight: '900',
    textAlign: 'center',
  },
});
