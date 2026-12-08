// The checks of the four typed task kinds added for the grammar tests: open cloze (`opencloze`), error correction by
// typing (`fix`), word bank (`bank`) and the typed noun form (`noun`). A pure module, no React.
//
// The typing rules are the transform / write rules (strictAnswerMatch: case and punctuation do not count, the accent
// switch decides on the accents).

import { strictAnswerMatch } from '@/lib/answerMatch';
import type { BankItem, ClozeItem, FixItem, NounItem } from '@/lib/grammar/lessonTypes';
import { clozeHint, clozeInfinitive, writtenSubjectRight, type GapInfo, type SubjectContext } from '@/lib/grammar/writtenSubject';

/** The gap mark of the open cloze and the word bank. */
export const GAP_MARK = '___';

/** The text pieces around the gaps: n gaps give n + 1 pieces. */
export function clozeParts(text: string): string[] {
  return text.split(GAP_MARK);
}

export function clozeGapCount(text: string): number {
  return clozeParts(text).length - 1;
}

/** Right if the typed text is the answer or one of the accepted forms. */
export function typedRight(typed: string, answer: string, accept: string[] | undefined, strictAccents: boolean): boolean {
  if (typed.trim() === '') return false;
  return [answer, ...(accept ?? [])].some((form) => strictAnswerMatch(typed, form, { strictAccents }));
}

/**
 * Per gap: is the typed word right? A missing entry is wrong.
 * With `subject` (a Spanish lesson), a fitting written-out subject pronoun in front of the form counts too, where the gap
 * has room for it (lib/grammar/writtenSubject.ts).
 */
export function gradeCloze(item: Pick<ClozeItem, 'answers' | 'accept'> & { text?: string }, typed: string[], strictAccents: boolean, subject?: SubjectContext): boolean[] {
  return item.answers.map((answer, i) => {
    const entry = typed[i] ?? '';
    if (typedRight(entry, answer, item.accept?.[i], strictAccents)) return true;
    if (!subject || item.text === undefined) return false;
    const parts = clozeParts(item.text);
    const gap: GapInfo = { before: parts.slice(0, i + 1).join(GAP_MARK), infinitive: clozeInfinitive(parts[i + 1] ?? ''), hint: clozeHint(parts[i + 1] ?? ''), after: parts[i + 1] ?? '' };
    return writtenSubjectRight(entry, [answer, ...(item.accept?.[i] ?? [])], gap, subject, strictAccents);
  });
}

export function isFixAnswerRight(typed: string, item: Pick<FixItem, 'answer' | 'accept'> & Partial<Pick<FixItem, 'es' | 'wrongIndex'>>, strictAccents: boolean, subject?: SubjectContext): boolean {
  if (typedRight(typed, item.answer, item.accept, strictAccents)) return true;
  if (!subject || item.es === undefined || item.wrongIndex === undefined) return false;
  const gap: GapInfo = { before: item.es.split(' ').slice(0, item.wrongIndex).join(' '), after: item.es.split(' ').slice(item.wrongIndex + 1).join(' ') };
  return writtenSubjectRight(typed, [item.answer, ...(item.accept ?? [])], gap, subject, strictAccents);
}

export function isBankAnswerRight(typed: string, item: Pick<BankItem, 'answer' | 'accept'> & Partial<Pick<BankItem, 'es' | 'word'>>, strictAccents: boolean, subject?: SubjectContext): boolean {
  if (typedRight(typed, item.answer, item.accept, strictAccents)) return true;
  if (!subject || item.es === undefined) return false;
  const gap: GapInfo = { before: item.es.split(GAP_MARK)[0], infinitive: item.word ?? null, after: item.es.split(GAP_MARK)[1] ?? '' };
  return writtenSubjectRight(typed, [item.answer, ...(item.accept ?? [])], gap, subject, strictAccents);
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
