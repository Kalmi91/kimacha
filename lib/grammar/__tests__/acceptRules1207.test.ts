// Acceptance rule decided on 2026-12-07 (C3): the form-matching task follows the accent switch for Spanish.

import { isFormAnswerRight } from '../typedAnswer';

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
