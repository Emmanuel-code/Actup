import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { COLORS } from '../theme';

const STEPS = [
  {
    title: '1. Pick a deck',
    body: 'Start with the free Everyday deck — 100 words of actions, animals and things.',
  },
  {
    title: '2. Phone on your forehead',
    body: 'Hold the phone to your forehead with the screen facing your friends. You cannot see the word — they can.',
  },
  {
    title: '3. Friends act it out',
    body: 'They act it, hum it or describe it — but they must not say the word itself.',
  },
  {
    title: '4. Shout your guesses',
    body: 'The mic is listening. Say the word out loud and the app celebrates when you get it right, then shows the next word.',
  },
  {
    title: '5. Tilt to skip',
    body: 'Stuck on a word? Tip the top of the phone down and it moves on. No penalty.',
  },
  {
    title: '6. 60 seconds, most wins',
    body: 'When the timer ends, pass the phone to the next player. Most correct words wins the round.',
  },
];

export default function HowToPlayScreen() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>How to play</Text>
      {STEPS.map((step) => (
        <View key={step.title} style={styles.step}>
          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepBody}>{step.body}</Text>
        </View>
      ))}
      <Pressable
        style={styles.button}
        onPress={() => router.push('/decks')}
      >
        <Text style={styles.buttonText}>Got it — let&apos;s play</Text>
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
    marginBottom: 20,
  },
  step: {
    marginBottom: 18,
  },
  stepTitle: {
    color: COLORS.yellow,
    fontSize: 18,
    fontWeight: '800',
  },
  stepBody: {
    color: COLORS.text,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 3,
  },
  button: {
    backgroundColor: COLORS.yellow,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 14,
  },
  buttonText: {
    color: COLORS.background,
    fontSize: 18,
    fontWeight: '900',
  },
  backLink: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
  },
});
