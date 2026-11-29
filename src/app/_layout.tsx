import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { COLORS } from '../theme';
import { useSettingsStore } from '../store/useSettingsStore';

export default function RootLayout() {
  const segments = useSegments();
  const hydrated = useSettingsStore((s) => s.hydrated);
  const onboardingDone = useSettingsStore((s) => s.onboardingDone);

  // Wait for AsyncStorage before deciding — otherwise Home flashes for a
  // frame before the onboarding gate kicks in.
  if (!hydrated) {
    return null;
  }

  const onOnboarding = segments[0] === 'onboarding';

  return (
    <>
      <StatusBar style="light" />
      {!onboardingDone && !onOnboarding && <Redirect href="/onboarding" />}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="decks" />
        <Stack.Screen name="how-to-play" />
        <Stack.Screen name="game" />
        <Stack.Screen name="daily" />
        <Stack.Screen name="solo" />
        <Stack.Screen name="results" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="store" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="ai-deck" />
      </Stack>
    </>
  );
}
