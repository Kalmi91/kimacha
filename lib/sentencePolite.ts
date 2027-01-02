// English "you" does not say who is spoken to; Spanish does. The prompt tells it where the sentence is not the familiar tú (Kálmán
// 2027-01-02: "how should I know it is usted?"). Pure.

const wordOf = (words: string): RegExp => new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, 'iu');
const TU = wordOf('tú|tus?|te|ti|contigo|eres|estás|tienes|\\p{L}+(?:as|es|ás|és|aste|iste)');
const ASKED = /^(?:[^¿]*,\s*)?¿(?:(?:qué|cómo|dónde|cuándo|cuál|cuántos hijos|me|no)\s+)?(\p{L}+)/iu;
const SU = wordOf('sus?|le');
const ONE = wordOf('tiene|va|puede|está|es|quiere|desea|vive|trabaja|habla');
const MANY = wordOf('tienen|van|pueden|están|son|quieren|desean|viven|trabajan|hablan|durmieron');

/** 'formal' = one person, politely (usted); 'plural' = several people (ustedes); undefined = nothing to tell. */
export function politeness(text: string, english: string): 'formal' | 'plural' | undefined {
  if (!/\byou(?:r|'re)?\b/i.test(english)) return undefined;
  if (wordOf('ustedes').test(text)) return 'plural';
  if (wordOf('usted').test(text)) return 'formal';
  if (!/\byou\b/i.test(english)) return SU.test(text) ? 'formal' : undefined;
  const verb = ASKED.exec(text)?.[1];
  if (!verb) return undefined;
  if (MANY.test(verb)) return 'plural';
  return ONE.test(verb) && !TU.test(text.replace(/\b(?:es|nos)\b/gi, '').replace(/(?<!\p{L})(?:unas|las|ellas)(?!\p{L})/giu, '')) ? 'formal' : undefined;
}
