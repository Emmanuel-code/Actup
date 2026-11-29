/**
 * Google Gemini, over plain REST — no SDK, no extra dependency.
 *
 * The player supplies their own FREE Gemini API key from Google AI
 * Studio (aistudio.google.com) and pastes it in Settings. The key is
 * stored on-device only (see src/store/useAiDecksStore.ts) and is never
 * bundled, logged, or sent anywhere except generativelanguage.googleapis.com.
 *
 * Honest limit: the live call has never run in this environment (no key,
 * no phone). The request shape follows the public Gemini REST API; if
 * Google renames the model or the endpoint, change GEMINI_MODEL below
 * and re-test on a real device.
 */
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

/** The model that writes the decks. Fast and cheap; change in one place. */
export const GEMINI_MODEL = 'gemini-2.0-flash';

/** Words a generated deck aims for. */
export const AI_DECK_TARGET_WORDS = 50;
/** A generated deck with fewer usable words than this is rejected. */
export const AI_DECK_MIN_WORDS = 20;

export type GeminiErrorCode =
  | 'missing-key'
  | 'network'
  | 'api'
  | 'bad-response'
  | 'too-few-words';

export class GeminiError extends Error {
  code: GeminiErrorCode;

  constructor(code: GeminiErrorCode, message: string) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
  }
}

/** The prompt that turns a topic into a playable deck. */
export function buildDeckPrompt(topic: string): string {
  return [
    'You are writing a word deck for a charades party game. The player holds a phone to their forehead, friends act out the word, and the player shouts guesses.',
    `The topic is: "${topic}".`,
    `Return a JSON array of exactly ${AI_DECK_TARGET_WORDS} short words or phrases that are fun to act out or describe for this topic. Rules:`,
    '- Every entry must be guessable by acting, humming, or describing it — no abstract concepts, no numbers, no dates.',
    '- Mix easy and hard entries.',
    '- Keep each entry to 4 words or fewer.',
    '- No duplicates, no near-duplicates.',
    '- Family-friendly: no slurs, no sexual content, no hate.',
    '- Reply with ONLY the JSON array, no other text.',
  ].join('\n');
}

/** Strip ```json fences in case the model wraps its answer anyway. */
function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * Clean + validate a parsed response: trim, drop empties and over-long
 * phrases, drop entries with odd characters, dedupe (case-insensitive),
 * cap at the target. Returns the usable words, in order.
 */
export function validateWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new GeminiError(
      'bad-response',
      'Gemini did not return a word list — try again.',
    );
  }
  const seen = new Set<string>();
  const words: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const word = entry.trim().replace(/\s+/g, ' ');
    if (!word) continue;
    if (word.split(' ').length > 5) continue;
    if (!/^[A-Za-z0-9][A-Za-z0-9 '&.,'’\-–]*$/.test(word)) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    words.push(word);
  }
  return words.slice(0, AI_DECK_TARGET_WORDS);
}

/** Pull the model's text out of a generateContent response, defensively. */
function extractCandidateText(data: unknown): string {
  if (typeof data !== 'object' || data === null) return '';
  const candidates = (data as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: unknown } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((part) => {
      if (typeof part !== 'object' || part === null) return '';
      const text = (part as { text?: unknown }).text;
      return typeof text === 'string' ? text : '';
    })
    .join('');
}

function extractApiErrorMessage(body: unknown): string {
  if (typeof body !== 'object' || body === null) return '';
  const error = (body as { error?: { message?: unknown } }).error;
  return typeof error?.message === 'string' ? error.message : '';
}

type GenerationConfig = {
  responseMimeType?: string;
  temperature?: number;
  maxOutputTokens?: number;
};

/**
 * One generateContent call, shared by deck generation and hints. Throws
 * GeminiError on every failure path; returns the model's raw text.
 */
async function callGeminiText(
  prompt: string,
  apiKey: string,
  generationConfig: GenerationConfig,
): Promise<string> {
  const key = apiKey.trim();
  if (!key) {
    throw new GeminiError(
      'missing-key',
      'Add your free Gemini API key in Settings first.',
    );
  }
  const url = `${GEMINI_API_BASE}/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });
  } catch {
    throw new GeminiError(
      'network',
      'Could not reach Gemini — check your connection and try again.',
    );
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = extractApiErrorMessage(await res.json());
    } catch {
      // Ignore a body we cannot read; the status is the message.
    }
    throw new GeminiError(
      'api',
      detail
        ? `Gemini said: ${detail}`
        : `Gemini returned ${res.status} — check your API key in Settings.`,
    );
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new GeminiError(
      'bad-response',
      'Gemini returned something unreadable — try again.',
    );
  }
  const text = extractCandidateText(data);
  if (!text) {
    throw new GeminiError(
      'bad-response',
      'Gemini returned an empty answer — try again.',
    );
  }
  return text;
}

/**
 * Generate ~50 actable words for a topic with Gemini. Throws GeminiError
 * with a human-readable message on every failure path.
 */
export async function generateWordsForTopic(
  topic: string,
  apiKey: string,
): Promise<string[]> {
  const text = await callGeminiText(buildDeckPrompt(topic), apiKey, {
    responseMimeType: 'application/json',
    temperature: 0.9,
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(text));
  } catch {
    throw new GeminiError(
      'bad-response',
      'Gemini did not return a word list — try again.',
    );
  }
  const words = validateWords(parsed);
  if (words.length < AI_DECK_MIN_WORDS) {
    throw new GeminiError(
      'too-few-words',
      `Gemini only gave ${words.length} usable words — try a different topic.`,
    );
  }
  return words;
}

/**
 * The prompt that asks Gemini for one action-description hint for a
 * single word. The hint must read like an ACTION DESCRIPTION — it tells
 * the friends HOW to act the word out ("You shake it to the music",
 * "You wear it on your head"), never the word itself and never what
 * the thing is. A definition or a synonym is not a hint.
 */
export function buildHintPrompt(word: string): string {
  return [
    'You are the game master of a charades party game. The player holds a phone to their forehead, friends act out the word, and the player shouts guesses.',
    `Give ONE short action description for the word "${word}" — tell the friends WHAT TO DO with their body, voice, or hands to act it out.`,
    'Examples of the shape: "You shake it to the music", "You wear it on your head", "You pretend to stir it in a big pot".',
    'Rules:',
    '- One sentence only, starting with "You".',
    '- Describe an ACTION to perform — never say what the thing is, never give a definition or a synonym.',
    '- Do NOT say the word, or any part of it, in the description.',
    '- Keep it playful and family-friendly.',
    '- Reply with ONLY the action description, no other text.',
  ].join('\n');
}

/**
 * One hint for one word, from Gemini. Short answer, low temperature, so
 * it comes back fast and stays on-topic. Throws GeminiError on every
 * failure path — the caller falls back to the local hint (see
 * src/game/hints.ts), so a failed hint never blocks the game.
 *
 * The caller must also check the clue with hintLeaksWord: if Gemini
 * says the word anyway, the local hint is used instead.
 */
export async function generateHint(
  word: string,
  apiKey: string,
): Promise<string> {
  const text = await callGeminiText(buildHintPrompt(word), apiKey, {
    temperature: 0.7,
    maxOutputTokens: 60,
  });
  const hint = text.trim().replace(/\s+/g, ' ');
  if (!hint) {
    throw new GeminiError(
      'bad-response',
      'Gemini returned an empty hint — try again.',
    );
  }
  return hint;
}
