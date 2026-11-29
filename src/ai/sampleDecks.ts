import afrobeatsWords from './samples/afrobeats-2026.json';
import footballWords from './samples/football-legends.json';
import weddingWords from './samples/ghanaian-wedding.json';

export type SampleAiDeck = {
  topic: string;
  title: string;
  words: string[];
};

/**
 * Bundled sample AI decks — the demo path.
 *
 * When the player has no Gemini API key, the generator offers these
 * instead of calling the API, so the whole create-a-deck flow is
 * testable with no key and no network. Each is 50 real words, written
 * by hand, not generated.
 */
export const SAMPLE_AI_DECKS: SampleAiDeck[] = [
  {
    topic: 'Ghanaian Wedding',
    title: 'Ghanaian Wedding',
    words: weddingWords,
  },
  {
    topic: 'Afrobeats 2026',
    title: 'Afrobeats 2026',
    words: afrobeatsWords,
  },
  {
    topic: 'Football Legends',
    title: 'Football Legends',
    words: footballWords,
  },
];

/** Find a sample by topic (case-insensitive, partial match either way). */
export function findSampleDeck(topic: string): SampleAiDeck | undefined {
  const needle = topic.trim().toLowerCase();
  if (!needle) return undefined;
  return SAMPLE_AI_DECKS.find(
    (sample) =>
      sample.topic.toLowerCase().includes(needle) ||
      needle.includes(sample.topic.toLowerCase()),
  );
}
