// The checks of the typed form and transform items. Pure, no React: the drill components and the regression tests
// (lib/grammar/__tests__/everyAnswerAccepted.frozen.test.ts) call the same functions.

import { strictAnswerMatch } from '@/lib/answerMatch';
import type { FormItem, TransformItem } from '@/lib/grammar/lessonTypes';

/**
 * The form item's check.
 * Hungarian: the word cards' rule (the accent switch decides; case and punctuation are always forgiven).
 * German: the umlaut and the ß are the grammar point (Vater / Väter), so they are never dropped; the accent switch only
 * decides whether the digraph spelling (Vaeter, Strasse) is taken for the real letters.
 * Every other language (Spanish): the accent switch decides, as on the deck, form-check and transform tasks.
 */
export function isFormAnswerRight(value: string, item: Pick<FormItem, 'answer' | 'accept'>, learnedLang: string, strictAccents: boolean): boolean {
  const targets = [item.answer, ...(item.accept ?? [])];
  return learnedLang === 'hu'
    ? targets.some((c) => strictAnswerMatch(value, c, { lang: 'hu', strictAccents }))
    : learnedLang === 'de'
      ? targets.some((c) => strictAnswerMatch(value, c, { lang: 'de', keepUmlauts: true, strictAccents }))
      : targets.some((c) => strictAnswerMatch(value, c, { strictAccents }));
}

/** The transform item's check: the typed sentence is the answer or an accepted form of it. */
export function isTransformAnswerRight(input: string, item: Pick<TransformItem, 'answer' | 'accept'>, strictAccents: boolean): boolean {
  const candidates = [item.answer, ...(item.accept ?? [])];
  return candidates.some((c) => strictAnswerMatch(input, c, { strictAccents }));
}
