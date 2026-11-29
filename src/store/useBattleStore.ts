import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BattleTeam, BattleTeamResult } from '../game/battle';

export type BattleTeamState = BattleTeamResult & {
  guessed: string[];
};

type BattleState = {
  /** Display names, typed on the Events → Battle screen. */
  teamAName: string;
  teamBName: string;
  /** Battle deck id — Everyday, free for everyone. */
  deckId: string;
  /** Shared seed: both teams play the same words in the same order. */
  seed: string;
  /** When this battle started (epoch ms); null = no battle running. */
  startedAt: number | null;
  teamA: BattleTeamState | null;
  teamB: BattleTeamState | null;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  /** Start a battle: names + deck + seed, no results yet. */
  startBattle: (
    teamAName: string,
    teamBName: string,
    deckId: string,
    seed: string,
  ) => void;
  /** Record one team's finished round (correct + skipped + words). */
  recordTeamResult: (team: BattleTeam, result: BattleTeamState) => void;
  /** Clear the battle (after the results, or to start over). */
  resetBattle: () => void;
};

export const useBattleStore = create<BattleState>()(
  persist(
    (set) => ({
      teamAName: 'Team A',
      teamBName: 'Team B',
      deckId: 'everyday',
      seed: '',
      startedAt: null,
      teamA: null,
      teamB: null,
      hydrated: false,
      startBattle: (teamAName, teamBName, deckId, seed) =>
        set({
          teamAName: teamAName.trim() || 'Team A',
          teamBName: teamBName.trim() || 'Team B',
          deckId,
          seed,
          startedAt: Date.now(),
          teamA: null,
          teamB: null,
        }),
      recordTeamResult: (team, result) =>
        set((state) =>
          team === 'A' ? { teamA: result } : { teamB: result },
        ),
      resetBattle: () =>
        set({
          teamAName: 'Team A',
          teamBName: 'Team B',
          deckId: 'everyday',
          seed: '',
          startedAt: null,
          teamA: null,
          teamB: null,
        }),
    }),
    {
      name: 'actup:battle:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        teamAName: state.teamAName,
        teamBName: state.teamBName,
        deckId: state.deckId,
        seed: state.seed,
        startedAt: state.startedAt,
        teamA: state.teamA,
        teamB: state.teamB,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useBattleStore.setState({ hydrated: true });
        }
      },
    },
  ),
);
