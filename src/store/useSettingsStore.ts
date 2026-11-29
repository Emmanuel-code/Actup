import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_CELEBRATION_VOICE,
  type CelebrationVoiceId,
} from '../game/celebrations';

type SettingsState = {
  /** Continent + country picked in onboarding. Null until picked. */
  continentId: string | null;
  countryId: string | null;
  /** True once onboarding has been completed (or skipped). */
  onboardingDone: boolean;
  /**
   * Kids & family mode (Phase 5): clean words only, bigger words on
   * screen. The store and AI decks stay exactly as they are — this
   * only changes the words played and how big they render.
   */
  kidsMode: boolean;
  /**
   * Funny celebration voice (Extras): how the spoken celebration
   * sounds — announcer, robot, or hype friend. Defaults to hype,
   * the delivery the app already used, so nothing changes for
   * existing players until they pick a voice in Settings.
   */
  celebrationVoice: CelebrationVoiceId;
  /** True once AsyncStorage has been read — the layout gate waits on this. */
  hydrated: boolean;
  setRegion: (continentId: string, countryId: string) => void;
  clearRegion: () => void;
  markOnboarded: () => void;
  setKidsMode: (kidsMode: boolean) => void;
  setCelebrationVoice: (celebrationVoice: CelebrationVoiceId) => void;
};

/**
 * Home region, persisted. The country sets the player's free home deck
 * (see src/iap/shop.ts) and can be changed later in Settings.
 */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      continentId: null,
      countryId: null,
      onboardingDone: false,
      kidsMode: false,
      celebrationVoice: DEFAULT_CELEBRATION_VOICE,
      hydrated: false,
      setRegion: (continentId, countryId) => set({ continentId, countryId }),
      clearRegion: () => set({ continentId: null, countryId: null }),
      markOnboarded: () => set({ onboardingDone: true }),
      setKidsMode: (kidsMode) => set({ kidsMode }),
      setCelebrationVoice: (celebrationVoice) => set({ celebrationVoice }),
    }),
    {
      name: 'actup:settings:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        continentId: state.continentId,
        countryId: state.countryId,
        onboardingDone: state.onboardingDone,
        kidsMode: state.kidsMode,
        celebrationVoice: state.celebrationVoice,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useSettingsStore.setState({ hydrated: true });
        }
      },
    },
  ),
);
