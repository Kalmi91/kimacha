// How a card's word differs from the other right words for its prompt, written in the learner's language. One file per direction,
// "<learned language>-<learner's language>.json": card id -> [note of the card's word, { other word: its note }].
// Web twin: index.web.ts (fetched, so the texts stay out of the entry bundle).
export type WordDifferences = Record<string, [string, Record<string, string>] | undefined>;

const FILES: Record<string, (() => unknown) | undefined> = {
  'es-en': () => require('./es-en.json'),
};

export const DIRECTIONS: readonly string[] = Object.keys(FILES);

/** The texts of a direction, or null when there are none (yet). */
export function wordDifferences(direction: string): WordDifferences | null {
  return (FILES[direction]?.() as WordDifferences | undefined) ?? null;
}

/** Makes the texts of a direction ready; here they already are. */
export async function loadWordDifferences(_direction: string): Promise<void> {}
