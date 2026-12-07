// The checks of the four typed task kinds added for the grammar tests: open cloze (`opencloze`), error correction by
// typing (`fix`), word bank (`bank`) and the typed noun form (`noun`). A pure module, no React.
//
// The typing rules are the transform / write rules (strictAnswerMatch: case and punctuation do not count, the accent
// switch decides on the accents).

import { strictAnswerMatch } from '@/lib/answerMatch';
import type { BankItem, ClozeItem, FixItem, NounItem } from '@/lib/grammar/lessonTypes';

/** The gap mark of the open cloze and the word bank. */
export const GAP_MARK = '___';

/** The text pieces around the gaps: n gaps give n + 1 pieces. */
export function clozeParts(text: string): string[] {
  return text.split(GAP_MARK);
}

export function clozeGapCount(text: string): number {
  return clozeParts(text).length - 1;
}

// The persons a Spanish verb form can belong to, read from its ending (and a few irregular forms): used only to check that
// a subject pronoun typed before the form is the form's own ("yo como" yes, "tú como" no). Where a form is ambiguous
// between persons, the pronoun of every possible person is accepted; an unknown ending accepts no pronoun.
const EL_PRETERITE_O = /^(\S*)(dijo|hizo|quiso|puso|supo|vino|tuvo|hubo|trajo|dio|vio|cupo|pudo|uvo|ujo)$/;
const PERSON_PRONOUNS: Record<string, string[]> = {
  yo: ['yo'],
  tu: ['tú'],
  el: ['él', 'ella', 'usted'],
  nos: ['nosotros', 'nosotras'],
  vos: ['vosotros', 'vosotras'],
  ellos: ['ellos', 'ellas', 'ustedes'],
};
// clitics and negation that come before the finite verb of a form ("me levanto", "no como")
const BEFORE_VERB = new Set(['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les', 'no']);

function personsOfForm(form: string): string[] {
  const words = form.normalize('NFC').toLowerCase().trim().split(/\s+/).filter((w) => !BEFORE_VERB.has(w));
  const verb = words[0] ?? '';
  const out: string[] = [];
  if (/^(soy|voy|doy|estoy|sé|he)$/.test(verb) || (/(o|é|í|ía|aba)$/.test(verb) && !EL_PRETERITE_O.test(verb))) out.push('yo');
  if (/(as|es|aste|iste|ás|és|ís)$/.test(verb)) out.push('tu');
  if (/(a|e|á|ó|ió|ía|aba)$/.test(verb) || EL_PRETERITE_O.test(verb)) out.push('el');
  if (/mos$/.test(verb)) out.push('nos');
  if (/(ais|eis|áis|éis|ois)$/.test(verb)) out.push('vos');
  if (/[aeoáéíó]n$/.test(verb)) out.push('ellos');
  return out;
}

/** True when `typed` is a subject pronoun of the person of `form` followed by `form`'s text (checked by the caller). */
function bareAfterOwnPronoun(typed: string, form: string, strictAccents: boolean): boolean {
  const words = typed.trim().split(/\s+/);
  if (words.length < 2) return false;
  const pronouns = personsOfForm(form).flatMap((p) => PERSON_PRONOUNS[p]);
  return pronouns.some((p) => strictAnswerMatch(words[0], p, { strictAccents })) && strictAnswerMatch(words.slice(1).join(' '), form, { strictAccents });
}

/** Right if the typed text is the answer or one of the accepted forms, also with the form's own subject pronoun written out. */
export function typedRight(typed: string, answer: string, accept: string[] | undefined, strictAccents: boolean): boolean {
  if (typed.trim() === '') return false;
  return [answer, ...(accept ?? [])].some((form) => strictAnswerMatch(typed, form, { strictAccents }) || bareAfterOwnPronoun(typed, form, strictAccents));
}

/** Per gap: is the typed word right? A missing entry is wrong. */
export function gradeCloze(item: Pick<ClozeItem, 'answers' | 'accept'>, typed: string[], strictAccents: boolean): boolean[] {
  return item.answers.map((answer, i) => typedRight(typed[i] ?? '', answer, item.accept?.[i], strictAccents));
}

export function isFixAnswerRight(typed: string, item: Pick<FixItem, 'answer' | 'accept'>, strictAccents: boolean): boolean {
  return typedRight(typed, item.answer, item.accept, strictAccents);
}

export function isBankAnswerRight(typed: string, item: Pick<BankItem, 'answer' | 'accept'>, strictAccents: boolean): boolean {
  return typedRight(typed, item.answer, item.accept, strictAccents);
}

export function isNounAnswerRight(typed: string, item: Pick<NounItem, 'answer' | 'accept'>, strictAccents: boolean): boolean {
  return typedRight(typed, item.answer, item.accept, strictAccents);
}

/** The sentence with its gap filled (the first gap only). */
export function filledSentence(es: string, answer: string): string {
  return es.replace(GAP_MARK, answer);
}

/** The text with every gap filled in order. */
export function filledCloze(text: string, answers: string[]): string {
  const parts = clozeParts(text);
  return parts.reduce((out, piece, i) => `${out}${piece}${i < parts.length - 1 ? (answers[i] ?? GAP_MARK) : ''}`, '');
}
