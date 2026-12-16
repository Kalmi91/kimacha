import { parseMarkup, plainMarkup, trailingFlags } from '../a2Markup';

describe('the markup of the A2 texts', () => {
  it('cuts colours, also inside a word', () => {
    expect(parseMarkup('tod{e o} y {a casa}')).toEqual([{ text: 'tod' }, { text: 'o', color: 'e' }, { text: ' y ' }, { text: 'casa', color: 'a' }]);
  });

  it('reads the plain stem as {t ..} and as the span of the data', () => {
    expect(parseMarkup('{t habl}{a ado}')).toEqual([{ text: 'habl', stem: true }, { text: 'ado', color: 'a' }]);
    expect(parseMarkup('{c he} <span class="st">habl</span>{c ado}')).toEqual([
      { text: 'he', color: 'c' },
      { text: ' ' },
      { text: 'habl', stem: true },
      { text: 'ado', color: 'c' },
    ]);
  });

  it('reads the flags, the label and the trailing flags', () => {
    const segs = parseMarkup('vosotros sabéis {:es}{:mx}{:la}');
    expect(segs.slice(1)).toEqual([{ flag: 'es' }, { flag: 'mx' }, { flag: 'la' }]);
    expect(trailingFlags(segs).flags).toEqual(['es', 'mx', 'la']);
    expect(parseMarkup('{:xx}')).toEqual([{ text: '{:xx}' }]);
  });

  it('reads marks, the underlined form and new lines', () => {
    expect(parseMarkup('[Sé] *dónde* vive\nAna')).toEqual([
      { text: 'Sé', under: true },
      { text: ' ' },
      { text: 'dónde', mark: true },
      { text: ' vive' },
      { br: true },
      { text: 'Ana' },
    ]);
  });

  it('gives the plain text without any markup', () => {
    expect(plainMarkup('{:es} *Hoy* [he comido] {a tacos}')).toBe('Hoy he comido tacos');
    expect(plainMarkup('{c he} <span class="st">habl</span>{c ado}')).toBe('he hablado');
  });
});
