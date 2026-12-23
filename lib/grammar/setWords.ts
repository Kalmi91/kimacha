// The open cloze whose gaps take set words (por / para, del / el, mi / tu, who / which): the learner picks one word of a small
// closed group, so a wrong one is another word, not a misspelling, and its letters are not compared (FB866). A pure module.

import { clozeParts } from '@/lib/grammar/typedKinds';
import type { ClozeItem } from '@/lib/grammar/lessonTypes';

// Articles, prepositions, pronouns, possessives, conjunctions, question words and the short indefinite words that the lessons
// ask for in a gap. No verb, noun or adjective: those are forms, where the letters that differ are the lesson.
const SET_WORDS: ReadonlySet<string> = new Set([
  // Spanish
  'el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas', 'del', 'al',
  'a', 'de', 'en', 'con', 'sin', 'por', 'para', 'sobre', 'entre', 'hasta', 'desde', 'hacia', 'según',
  'yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'ellos', 'ellas', 'ustedes',
  'me', 'te', 'se', 'nos', 'le', 'les', 'mí', 'ti', 'conmigo', 'contigo',
  'mi', 'mis', 'tu', 'tus', 'su', 'sus',
  'y', 'e', 'o', 'u', 'ni', 'no', 'si', 'que', 'pero', 'porque', 'como', 'cuando', 'donde', 'quien', 'quienes',
  'qué', 'cómo', 'cuándo', 'dónde', 'quién', 'quiénes', 'cuál', 'cuáles', 'cuánto', 'cuánta', 'cuántos', 'cuántas',
  'algo', 'nada', 'alguien', 'nadie', 'nunca', 'cada', 'más', 'menos',
  // English
  'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'of', 'to', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'since', 'about',
  'what', 'who', 'whose', 'which', 'where', 'when', 'why', 'how',
]);

/** Every gap of the item takes a set word. */
export function takesSetWords(item: Pick<ClozeItem, 'answers'>): boolean {
  return item.answers.every((a) => SET_WORDS.has(a.toLowerCase()));
}

/** What was typed in each gap, read back from the filled text (filledCloze); null when the text is not this item's. */
export function typedInGaps(text: string, filled: string): string[] | null {
  const parts = clozeParts(text);
  if (!filled.startsWith(parts[0])) return null;
  const typed: string[] = [];
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const end = last ? filled.length - parts[i].length : filled.indexOf(parts[i], at);
    if (end < at || !filled.startsWith(parts[i], end)) return null;
    typed.push(filled.slice(at, end).trim());
    at = end + parts[i].length;
  }
  return typed;
}
