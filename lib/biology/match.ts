// Answer matching of the Biología deck. Case and accent tolerance (and the strict-accents switch) are the main
// cards' own: everything goes through strictAnswerMatch (lib/answerMatch.ts).

import { strictAnswerMatch } from '../answerMatch';
import type { BioWord } from './types';

/** The separate meanings of a Hungarian entry: split on "," or ";", trimmed, empties dropped. */
export function splitMeanings(hu: string): string[] {
  return hu
    .split(/[,;]/)
    .map((m) => m.trim())
    .filter((m) => m.length > 0);
}

/** "mintanégyzet (kvadrát)" -> ["mintanégyzet (kvadrát)", "mintanégyzet", "kvadrát"]; a meaning without brackets -> itself. */
function meaningForms(meaning: string): string[] {
  const forms = [meaning];
  const bare = meaning.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (bare && bare !== meaning) forms.push(bare);
  for (const m of meaning.matchAll(/\(([^)]+)\)/g)) forms.push(m[1].trim());
  return forms;
}

/** Step 2: any meaning of `hu` (or its bare / bracketed part) typed in Hungarian is right. */
export function matchHungarian(typed: string, hu: string, strictAccents = false): boolean {
  if (typed.trim().length === 0) return false;
  return splitMeanings(hu).some((m) =>
    meaningForms(m).some((form) => strictAnswerMatch(typed, form, { strictAccents, lang: 'hu' }))
  );
}

/** Step 3 (and every review card): the Spanish headword typed, nouns with their article. */
export function matchSpanish(typed: string, es: string, strictAccents = false): boolean {
  if (typed.trim().length === 0) return false;
  return strictAnswerMatch(typed, es, { strictAccents, lang: 'es' });
}

/** The answer shown after a wrong step 2: all meanings of the word. */
export function hungarianAnswer(word: BioWord): string {
  return splitMeanings(word.hu).join(', ');
}
