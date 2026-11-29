import { generateWordsForTopic } from './gemini';
import { SAMPLE_AI_DECKS, findSampleDeck } from './sampleDecks';
import {
  newAiDeckId,
  type AiDeck,
} from '../store/useAiDecksStore';

/**
 * AI deck generation is a World Pass perk. Free players get exactly ONE
 * AI deck as a taste; after that, creating requires an active World Pass
 * subscription. Saved AI decks stay playable even if the subscription
 * later lapses — only creation is gated.
 */
export function canCreateAiDeck(
  worldPass: boolean,
  freeAiDeckUsed: boolean,
): boolean {
  return worldPass || !freeAiDeckUsed;
}

export type GeneratedDeck = {
  words: string[];
  source: 'gemini' | 'sample';
  /** Which sample was used, when the demo path ran. */
  sampleTopic?: string;
};

/**
 * Generate words for a topic. With a Gemini API key this calls the API;
 * without one it loads a bundled sample deck instead (demo path — no
 * network, no key, clearly labeled in the UI). Throws on empty topics
 * and on every Gemini failure (see gemini.ts).
 */
export async function generateAiDeckWords(
  topic: string,
  apiKey: string | null,
): Promise<GeneratedDeck> {
  const trimmed = topic.trim();
  if (!trimmed) {
    throw new Error('Type a topic first — anything you can act out.');
  }
  if (apiKey) {
    const words = await generateWordsForTopic(trimmed, apiKey);
    return { words, source: 'gemini' };
  }
  const sample = findSampleDeck(trimmed) ?? SAMPLE_AI_DECKS[0];
  return { words: [...sample.words], source: 'sample', sampleTopic: sample.topic };
}

/** Tidy a typed topic into a deck title. */
export function titleForTopic(topic: string): string {
  const trimmed = topic.trim();
  if (!trimmed) return 'AI Deck';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Build the deck object to save, from generated words. */
export function buildAiDeck(
  topic: string,
  generated: GeneratedDeck,
): AiDeck {
  return {
    id: newAiDeckId(),
    topic: topic.trim(),
    title: titleForTopic(topic),
    words: generated.words,
    createdAt: Date.now(),
    source: generated.source,
  };
}
