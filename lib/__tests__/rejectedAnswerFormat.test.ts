import { codePoints, formatRejectedAnswers, isRejectedAnswerEntry, MAX_REJECTED_ROWS, MAX_REJECTED_TEXT } from '../rejectedAnswerFormat';

const entry = { at: 0, where: 'deck', itemId: 'topic:1', typed: 'hablo', expected: 'hablé', lang: 'es', strictAccents: true };

it('has the specified limits', () => {
  expect(MAX_REJECTED_ROWS).toBe(500);
  expect(MAX_REJECTED_TEXT).toBe(200);
});
it('shows every code point, also combining and no-break characters', () => {
  expect(codePoints('é')).toBe('U+0065 U+0301');
  expect(codePoints('a b')).toBe('U+0061 U+00A0 U+0062');
  expect(codePoints('')).toBe('');
});
it('gives an empty string for an empty list', () => {
  expect(formatRejectedAnswers([])).toBe('');
});
it('writes one line per entry, also when typed holds a newline', () => {
  const text = formatRejectedAnswers([{ ...entry, typed: 'a\nb' }, entry]);
  expect(text.startsWith('Rejected answers\n')).toBe(true);
  expect(text.endsWith('\n')).toBe(true);
  expect(text.split('\n')).toHaveLength(4);
  expect(text).toContain('1970-01-01T00:00:00.000Z deck topic:1 lang=es accents=1 typed="a\\nb" expected="hablé" codes=U+0061 U+000A U+0062\n');
});
it('accepts a full entry and rejects a missing or wrongly typed field', () => {
  expect(isRejectedAnswerEntry(entry)).toBe(true);
  for (const key of Object.keys(entry)) {
    const missing: Record<string, unknown> = { ...entry };
    delete missing[key];
    expect(isRejectedAnswerEntry(missing)).toBe(false);
    expect(isRejectedAnswerEntry({ ...entry, [key]: key === 'at' ? 'x' : 5 })).toBe(false);
  }
  expect(isRejectedAnswerEntry({ ...entry, at: NaN })).toBe(false);
  expect(isRejectedAnswerEntry(null)).toBe(false);
  expect(isRejectedAnswerEntry('x')).toBe(false);
});
