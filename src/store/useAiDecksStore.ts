import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AiDeckSource = 'gemini' | 'sample';

export type AiDeck = {
  /** Unique id, e.g. 'ai-m3...'. The game screen resolves it via getDeck. */
  id: string;
  /** The topic the player typed, e.g. 'Ghanaian wedding'. */
  topic: string;
  /** Display title — the topic, tidied up. */
  title: string;
  words: string[];
  createdAt: number;
  source: AiDeckSource;
};

type AiDecksState = {
  /** Custom decks, newest first. */
  decks: AiDeck[];
  /**
   * The player's own free Gemini API key from Google AI Studio. Stored
   * on-device only, never bundled, never sent anywhere except Gemini.
   * Null until the player pastes one in Settings.
   */
  apiKey: string | null;
  /**
   * The free taste: free players get exactly ONE AI deck. Set when that
   * deck is saved. World Pass subscribers never need it.
   */
  freeAiDeckUsed: boolean;
  /** True once AsyncStorage has been read. */
  hydrated: boolean;
  addDeck: (deck: AiDeck) => void;
  removeDeck: (id: string) => void;
  setApiKey: (key: string | null) => void;
  markFreeAiDeckUsed: () => void;
};

/** Unique id for a new AI deck. */
export function newAiDeckId(): string {
  return `ai-${Date.now().toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}

/**
 * The player's own AI decks, persisted on the device. Saved AI decks
 * stay playable even if a World Pass subscription later lapses — only
 * CREATING new ones is gated (see src/ai/deckGenerator.ts).
 */
export const useAiDecksStore = create<AiDecksState>()(
  persist(
    (set) => ({
      decks: [],
      apiKey: null,
      freeAiDeckUsed: false,
      hydrated: false,
      addDeck: (deck) =>
        set((state) => ({ decks: [deck, ...state.decks] })),
      removeDeck: (id) =>
        set((state) => ({
          decks: state.decks.filter((deck) => deck.id !== id),
        })),
      setApiKey: (key) =>
        set({ apiKey: key && key.trim() ? key.trim() : null }),
      markFreeAiDeckUsed: () => set({ freeAiDeckUsed: true }),
    }),
    {
      name: 'actup:ai-decks:v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        decks: state.decks,
        apiKey: state.apiKey,
        freeAiDeckUsed: state.freeAiDeckUsed,
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error) {
          useAiDecksStore.setState({ hydrated: true });
        }
      },
    },
  ),
);
