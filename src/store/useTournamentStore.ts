import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  nextStage,
  passesThreshold,
  rankWeeklyTotals,
  weekKey,
  weeklyTotal,
  type TournamentStage,
  type WeeklyLeaderboardEntry,
} from '../game/tournament';

export type TournamentLastRound = {
  weekKey: string;
  stage: TournamentStage;
  score: number;
  passed: boolean;
  at: number;
};

export type WeeklyHistoryLine = {
  total: number;
  bestSingle: number;
  champion: boolean;
};

type TournamentState = {
  /** Monday key of the week this progress belongs to. */
  weekKey: string | null;
  /** Next stage to play this week — 'champion' once the final is won. */
  stage: TournamentStage | 'champion';
  /** Best score per stage this week (replays can only improve it). */
  bestByStage: Partial<Record<TournamentStage, number>>;
  /** One line per week played, for the local leaderboard. */
  weeklyHistory: Record<string, WeeklyHistoryLine>;
  /** The most recent tournament round, for the "you advanced" banner. */
  lastRound: TournamentLastRound | null;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  /** Drop last week's progress when a new week starts. */
  ensureCurrentWeek: (now?: Date) => void;
  /**
   * Record a finished bracket round. Returns whether the score cleared
   * the stage bar and whether the player is now the week's champion.
   * Playing a stage you already cleared still counts toward the weekly
   * total (best score per stage), but never re-opens a later stage.
   */
  recordTournamentRound: (
    stage: TournamentStage,
    score: number,
    now?: Date,
  ) => { passed: boolean; champion: boolean };
};

/** Fresh state for a new week. */
function freshWeek(key: string): Pick<
  TournamentState,
  'weekKey' | 'stage' | 'bestByStage' | 'lastRound'
> {
  return { weekKey: key, stage: 'quarter', bestByStage: {}, lastRound: null };
}

export const useTournamentStore = create<TournamentState>()(
  persist(
    (set) => ({
      weekKey: null,
      stage: 'quarter',
      bestByStage: {},
      weeklyHistory: {},
      lastRound: null,
      hydrated: false,
      ensureCurrentWeek: (now = new Date()) =>
        set((state) => {
          const key = weekKey(now);
          if (state.weekKey === key) return state;
          return { ...freshWeek(key) };
        }),
      recordTournamentRound: (stage, score, now = new Date()) => {
        const key = weekKey(now);
        const passed = passesThreshold(score, stage);
        let champion = false;
        set((state) => {
          const base =
            state.weekKey === key
              ? state
              : { ...state, ...freshWeek(key) };
          const bestByStage = {
            ...base.bestByStage,
            [stage]: Math.max(base.bestByStage[stage] ?? 0, score),
          };
          const next = passed ? nextStage(stage) : base.stage;
          // Advancement only moves forward: replaying an earlier stage
          // never drags the player back from a later one.
          const order: (TournamentStage | 'champion')[] = [
            'quarter',
            'semi',
            'final',
            'champion',
          ];
          const stageNext =
            order.indexOf(next) > order.indexOf(base.stage)
              ? next
              : base.stage;
          champion = stageNext === 'champion';
          const total = weeklyTotal(bestByStage);
          const prevLine = base.weeklyHistory[key];
          const weeklyHistory = {
            ...base.weeklyHistory,
            [key]: {
              total,
              bestSingle: Math.max(prevLine?.bestSingle ?? 0, score),
              champion: prevLine?.champion === true || champion,
            },
          };
          return {
            weekKey: key,
            stage: stageNext,
            bestByStage,
            weeklyHistory,
            lastRound: { weekKey: key, stage, score, passed, at: Date.now() },
          };
        });
        return { passed, champion };
      },
    }),
    {
      name: 'actup:tournament:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        weekKey: state.weekKey,
        stage: state.stage,
        bestByStage: state.bestByStage,
        weeklyHistory: state.weeklyHistory,
        lastRound: state.lastRound,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useTournamentStore.setState({ hydrated: true });
        }
      },
    },
  ),
);

/** The local leaderboard (this phone only), highest total first. */
export function localLeaderboard(
  weeklyHistory: Record<string, WeeklyHistoryLine>,
): WeeklyLeaderboardEntry[] {
  return rankWeeklyTotals(
    Object.entries(weeklyHistory).map(([key, line]) => ({
      weekKey: key,
      total: line.total,
      champion: line.champion,
    })),
  );
}
