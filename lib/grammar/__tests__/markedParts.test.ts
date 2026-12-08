import { splitMarked, stripMarks } from '../markedParts';

describe('splitMarked', () => {
  it('splits a form into plain and marked parts', () => {
    expect(splitMarked('s[i]guió')).toEqual([
      { text: 's', marked: false },
      { text: 'i', marked: true },
      { text: 'guió', marked: false },
    ]);
  });

  it('handles two marks in one form', () => {
    expect(splitMarked('p[i]d[i]ó')).toEqual([
      { text: 'p', marked: false },
      { text: 'i', marked: true },
      { text: 'd', marked: false },
      { text: 'i', marked: true },
      { text: 'ó', marked: false },
    ]);
  });

  it('handles a reflexive form and a mark at the start or end', () => {
    expect(splitMarked('se v[i]stió')).toEqual([
      { text: 'se v', marked: false },
      { text: 'i', marked: true },
      { text: 'stió', marked: false },
    ]);
    expect(splitMarked('[Y]o')).toEqual([
      { text: 'Y', marked: true },
      { text: 'o', marked: false },
    ]);
    expect(splitMarked('le[í]')).toEqual([
      { text: 'le', marked: false },
      { text: 'í', marked: true },
    ]);
  });

  it('returns one plain part for text without brackets, none for empty', () => {
    expect(splitMarked('pidió')).toEqual([{ text: 'pidió', marked: false }]);
    expect(splitMarked('')).toEqual([]);
  });

  it('stripMarks removes the brackets', () => {
    expect(stripMarks('se v[i]stió')).toBe('se vistió');
    expect(stripMarks('p[i]d[i]ó')).toBe('pidió');
  });
});
