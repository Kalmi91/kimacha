// The sentences for learners of German and of English: one text in four languages for all six pairs (lib/sentenceSet.ts).
import type { Lang } from '@/lib/languagePair';
import modes from './modes-de-en.json';
import words from './modes-de-en-words.json';

/** Its four texts: `COLUMNS` of lib/sentenceSet.ts gives the languages. */
export type SharedRow = [de: string, en: string, hu: string, es: string];
/** `de` and `en`: for each word card its sentences among `rows`, the shortest first. */
export type SharedGroup = { rows: SharedRow[] } & Record<Extract<Lang, 'de' | 'en'>, Record<string, number[]>>;
export interface SharedData {
  grow: SharedGroup[];
  talks: { id: string; level: string; title: SharedRow; turns: SharedRow[][] }[];
}

export function modesDeEn(): SharedData {
  const { grow, talks } = modes as unknown as SharedData;
  return { grow: [...grow, ...(words as unknown as Pick<SharedData, 'grow'>).grow], talks };
}
