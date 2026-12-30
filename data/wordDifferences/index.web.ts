// Web twin of index.ts: the texts are static files (scripts/build-web-content.mjs writes dist/content/word-diff-<direction>.json),
// fetched when a card screen opens. Without them (offline, a direction with no texts) the card just has no explanation.
import type { WordDifferences } from './index';

export type { WordDifferences };

// the directions that have texts (the same as in index.ts)
export const DIRECTIONS: readonly string[] = [
  'es-en', 'es-hu', 'es-de',
  'en-es', 'en-hu', 'en-de',
  'hu-en', 'hu-es', 'hu-de',
  'de-en', 'de-es', 'de-hu',
];

const loaded = new Map<string, WordDifferences>();
const running = new Map<string, Promise<void>>();

export function wordDifferences(direction: string): WordDifferences | null {
  return loaded.get(direction) ?? null;
}

export function loadWordDifferences(direction: string): Promise<void> {
  if (!DIRECTIONS.includes(direction)) return Promise.resolve();
  let run = running.get(direction);
  if (!run) {
    run = fetch(`/content/word-diff-${direction}.json`, { cache: 'no-cache' })
      .then(async (res) => { if (res.ok) loaded.set(direction, (await res.json()) as WordDifferences); })
      // the next card screen tries again
      .catch(() => { running.delete(direction); });
    running.set(direction, run);
  }
  return run;
}
