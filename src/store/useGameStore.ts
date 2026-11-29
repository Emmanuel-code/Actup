import { create } from 'zustand';

export type RoundResult = {
  deckId: string;
  deckTitle: string;
  score: number;
  guessed: string[];
  skipped: string[];
};

type GameStore = {
  selectedDeckId: string;
  lastResult: RoundResult | null;
  selectDeck: (id: string) => void;
  setLastResult: (result: RoundResult | null) => void;
};

/** Light shared state: which deck is selected, and the last round's result. */
export const useGameStore = create<GameStore>()((set) => ({
  selectedDeckId: 'everyday',
  lastResult: null,
  selectDeck: (id) => set({ selectedDeckId: id }),
  setLastResult: (result) => set({ lastResult: result }),
}));
