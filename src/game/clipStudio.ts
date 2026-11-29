import { Share } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import type { RoundResult } from '../store/useGameStore';

/** How many guessed words make the recap (card + text). */
export const RECAP_GUESSED_COUNT = 5;
/** How many skipped words get a "still stumped us" mention. */
export const RECAP_SKIPPED_COUNT = 3;

/**
 * "Best" words, honestly defined: the longest ones first — usually the
 * funniest multi-word phrases ("Dancing Azonto" beats "Cat") — ties broken
 * by play order, displayed back in play order. No humour model, just length.
 */
export function pickTopWords(words: string[], count: number): string[] {
  return words
    .map((word, index) => ({ word, index }))
    .sort((a, b) => b.word.length - a.word.length || a.index - b.index)
    .slice(0, count)
    .sort((a, b) => a.index - b.index)
    .map(({ word }) => word);
}

/** The plain-text recap, for the native share sheet when no image is available. */
export function buildRecapText(result: RoundResult): string {
  const top = pickTopWords(result.guessed, RECAP_GUESSED_COUNT);
  const stumped = result.skipped.slice(0, RECAP_SKIPPED_COUNT);
  const lines = [
    `🎉 I scored ${result.score} ${result.score === 1 ? 'word' : 'words'} in 60 seconds playing Act Up!`,
    `🃏 Deck: ${result.deckTitle}`,
  ];
  if (top.length > 0) lines.push(`✅ Nailed: ${top.join(', ')}`);
  if (stumped.length > 0) lines.push(`😅 Still got us: ${stumped.join(', ')}`);
  lines.push('', 'Think you can beat me? Play Act Up!');
  return lines.join('\n');
}

/**
 * Capture the recap card to a PNG and open the native share sheet with it.
 * Returns true when the image share sheet opened, false when anything in
 * the image path failed — the caller should then fall back to text.
 * The tmp file is released once the share sheet is dismissed.
 */
export async function shareRecapImage(
  cardRef: RefObject<ComponentRef<typeof View> | null>,
): Promise<boolean> {
  let uri: string | null = null;
  try {
    uri = await captureRef(cardRef, {
      format: 'png',
      result: 'tmpfile',
      fileName: 'act-up-round',
    });
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: 'Share your round',
    });
    return true;
  } catch {
    return false;
  } finally {
    if (uri) releaseCapture(uri);
  }
}

/** Share the round as plain text through the native share sheet. */
export async function shareRecapText(result: RoundResult): Promise<void> {
  try {
    await Share.share({ message: buildRecapText(result) });
  } catch {
    // The sheet was dismissed or sharing is unavailable — nothing to do.
  }
}
