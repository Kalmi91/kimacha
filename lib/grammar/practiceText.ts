// Small text helpers of the "Preterite or imperfect?" practice: the data marks a verb form with `*...*`, a gap is `___`.
// No React here.

export interface MarkSeg {
  text: string;
  mark: boolean;
}

/** The text cut at its `*...*` marks; the marks themselves are dropped. */
export function splitMarks(text: string): MarkSeg[] {
  const out: MarkSeg[] = [];
  let mark = false;
  for (const part of text.split('*')) {
    if (part !== '') out.push({ text: part, mark });
    mark = !mark;
  }
  return out;
}

/** The text without its marks. */
export const plainText = (text: string): string => text.replace(/\*/g, '');

/** A tense name inside a sentence: lower case, except in German where nouns keep their capital. */
export const tenseInSentence = (name: string, lang: string): string => (lang === 'de' ? name : name.toLowerCase());

/** `Put this in the {tense}` cut at the placeholder: [before, after]; a text without it gives [text, '']. */
export function splitTensePlaceholder(template: string): [string, string] {
  const i = template.indexOf('{tense}');
  return i < 0 ? [template, ''] : [template.slice(0, i), template.slice(i + '{tense}'.length)];
}
