// The answer checks of the A2 exercises. They run on the same rules as the first practice lesson (lessonPractice.ts):
// the accepted lists are final, the accent setting decides, "I mistyped" is the learner's own word. No React here.

import type { A2Cell, A2TransformItem, A2TransItem } from './a2Practice';
import { fromEsAccept, isTypedRight, type TransItem } from './lessonPractice';

/** Sentence rewrite: one of the accepted answers, and never the sentence as it was given. */
export function a2TransformRight(item: A2TransformItem, value: string, strictAccents: boolean): boolean {
  if (isTypedRight(value, [item.sentence], 'es', strictAccents)) return false;
  return isTypedRight(value, item.accept, 'es', strictAccents);
}

/** Translate: into Spanish (typed Spanish) or into the learner's language (typed in it). */
export function a2TransRight(item: A2TransItem, value: string, learner: string, strictAccents: boolean): boolean {
  return item.dir === 'toEs'
    ? isTypedRight(value, item.accept, 'es', strictAccents)
    : isTypedRight(value, fromEsAccept(item as unknown as Extract<TransItem, { dir: 'fromEs' }>, learner), learner, strictAccents);
}

/** A table cell: the typed Spanish form. */
export const a2CellRight = (cell: A2Cell, value: string, strictAccents: boolean): boolean => isTypedRight(value, cell.accept, 'es', strictAccents);
