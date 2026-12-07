// Acceptance rules decided on 2026-12-07 (C3, C5): the form-matching task follows the accent switch for Spanish,
// and the grammar fill-in tasks accept the matching subject pronoun written out ("yo como" for "como").

import { isFormAnswerRight } from '../typedAnswer';
import { gradeCloze, isBankAnswerRight, isFixAnswerRight } from '../typedKinds';

describe('C3: the form task follows the accent switch (Spanish)', () => {
  const item = { answer: 'está', accept: undefined };
  it('lenient mode accepts a missing accent', () => {
    expect(isFormAnswerRight('esta', item, 'es', false)).toBe(true);
  });
  it('strict mode still needs the accent', () => {
    expect(isFormAnswerRight('esta', item, 'es', true)).toBe(false);
    expect(isFormAnswerRight('está', item, 'es', true)).toBe(true);
  });
  it('a real letter difference stays wrong on the lenient mode', () => {
    expect(isFormAnswerRight('estó', item, 'es', false)).toBe(false);
    expect(isFormAnswerRight('estas', item, 'es', false)).toBe(false);
  });
});

describe('C5: a written-out matching subject pronoun is right in the fill-in tasks', () => {
  const cloze = { answers: ['como'], accept: undefined };
  it('the pronoun of the answer\'s own person is accepted', () => {
    expect(gradeCloze(cloze, ['yo como'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['come'] }, ['ella come'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['comemos'] }, ['nosotras comemos'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['comen'] }, ['ustedes comen'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['soy'] }, ['yo soy'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['hizo'] }, ['él hizo'], true)).toEqual([true]);
    expect(gradeCloze({ answers: ['me levanto'] }, ['yo me levanto'], true)).toEqual([true]);
  });
  it('the other fill-in kinds accept it too', () => {
    expect(isFixAnswerRight('yo como', { answer: 'como' }, true)).toBe(true);
    expect(isBankAnswerRight('tú comes', { answer: 'comes' }, true)).toBe(true);
  });
  it('the accent switch still decides on the rest', () => {
    expect(gradeCloze({ answers: ['está'] }, ['él esta'], false)).toEqual([true]);
    expect(gradeCloze({ answers: ['está'] }, ['él esta'], true)).toEqual([false]);
  });
  it('a pronoun of the WRONG person stays wrong', () => {
    expect(gradeCloze(cloze, ['tú como'], true)).toEqual([false]);
    expect(gradeCloze(cloze, ['ellos como'], true)).toEqual([false]);
    expect(gradeCloze({ answers: ['hizo'] }, ['yo hizo'], true)).toEqual([false]);
    expect(gradeCloze({ answers: ['comes'] }, ['yo comes'], true)).toEqual([false]);
  });
  it('a real difference in the verb stays wrong, and a lone pronoun is no answer', () => {
    expect(gradeCloze(cloze, ['yo comes'], true)).toEqual([false]);
    expect(gradeCloze(cloze, ['yo'], true)).toEqual([false]);
  });
});
