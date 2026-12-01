import { accentKeysFor, insertAtCaret } from '../accentKeys';

describe('accentKeysFor', () => {
  it('gives the nine Hungarian accent letters for hu', () => {
    expect(accentKeysFor('hu')).toEqual(['á', 'é', 'í', 'ó', 'ö', 'ő', 'ú', 'ü', 'ű']);
  });
  it.each(['es', 'en', 'de'])('gives no keys for %s', (lang) => {
    expect(accentKeysFor(lang)).toEqual([]);
  });
});

describe('insertAtCaret', () => {
  it('appends with a null selection', () => {
    expect(insertAtCaret('ab', null, 'á')).toEqual({ text: 'abá', caret: 3 });
  });
  it('inserts in the middle', () => {
    expect(insertAtCaret('abcd', { start: 2, end: 2 }, 'ő')).toEqual({ text: 'abőcd', caret: 3 });
  });
  it('replaces a selected range', () => {
    expect(insertAtCaret('abcd', { start: 1, end: 3 }, 'ű')).toEqual({ text: 'aűd', caret: 2 });
  });
  it('clamps a stale selection past the end', () => {
    expect(insertAtCaret('', { start: 4, end: 4 }, 'á')).toEqual({ text: 'á', caret: 1 });
    expect(insertAtCaret('ol', { start: 9, end: 9 }, 'á')).toEqual({ text: 'olá', caret: 3 });
  });
  it('clamps a reversed out-of-range selection', () => {
    expect(insertAtCaret('ol', { start: 9, end: 1 }, 'á')).toEqual({ text: 'oá', caret: 2 });
  });
});
