import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { nextStreak } from '../game/streak';

export type DailyResult = 'won' | 'lost';

type DailyState = {
  /**
   * Current daily streak, in days. A day counts when the daily word
   * round is finished (won or lost — showing up is the streak, not
   * winning). One missed day does not break it; two consecutive missed
   * days reset it to 1 — see src/game/streak.ts for the grace rule.
   */
  streak: number;
  /** YYYY-MM-DD of the last day the daily word was played, or null. */
  lastPlayedDate: string | null;
  /** Whether the last daily round played was won or lost. */
  lastDailyResult: DailyResult | null;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  /**
   * Record a finished daily round for `today` (YYYY-MM-DD). Playing
   * twice on the same day leaves the streak untouched.
   */
  recordDailyPlayed: (today: string, result: DailyResult) => void;
};

/**
 * Daily word + streak state, persisted on the device. The daily word
 * itself needs no storage — it is derived from the date
 * (see src/game/dailyWord.ts) — only the streak and the last result
 * live here.
 */
export const useDailyStore = create<DailyState>()(
  persist(
    (set) => ({
      streak: 0,
      lastPlayedDate: null,
      lastDailyResult: null,
      hydrated: false,
      recordDailyPlayed: (today, result) =>
        set((state) => {
          const next = nextStreak(
            { streak: state.streak, lastPlayedDate: state.lastPlayedDate },
            today,
          );
          return {
            streak: next.streak,
            lastPlayedDate: next.lastPlayedDate,
            lastDailyResult: result,
          };
        }),
    }),
    {
      name: 'actup:daily:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        streak: state.streak,
        lastPlayedDate: state.lastPlayedDate,
        lastDailyResult: state.lastDailyResult,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useDailyStore.setState({ hydrated: true });
        }
      },
    },
  ),
);
