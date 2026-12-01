// Hungarian: curated other word orders are accepted (opt-in, hu only) with a note; the stored order stays the taught one.
import { gradeSentenceAnswer, suggestedGrade } from '../pcicMatch';
import { huAltOrders, sameWordsHu } from '../huWordOrder';

jest.mock('@/data/sentences/order-hu.json', () => ({ 'Az e-mail fontos.': ['Fontos az e-mail.'], 'Megeszem az almát.': ['Az almát eszem meg.'] }));

const ON = { altOrders: true };

describe('gradeSentenceAnswer, Hungarian alternative orders', () => {
  it('accepts a listed order, with or without the stop and case, and keeps the stored sentence as best', () => {
    for (const typed of ['Fontos az e-mail.', 'fontos az e-mail']) {
      const g = gradeSentenceAnswer(typed, 'Az e-mail fontos.', false, 'hu', ON);
      expect(g.match).toBe('exact');
      expect(g.altOrder).toBe(true);
      expect(g.best).toBe('Az e-mail fontos.');
      expect(suggestedGrade(g)).toBe('good');
    }
  });

  it('a missing accent follows the strict-accents switch', () => {
    const lenient = gradeSentenceAnswer('Az almat eszem meg', 'Megeszem az almát.', false, 'hu', ON);
    expect(suggestedGrade(lenient)).toBe('good');
    expect(lenient.altOrder).toBe(true);
    const strict = gradeSentenceAnswer('Az almat eszem meg', 'Megeszem az almát.', true, 'hu', ON);
    expect(suggestedGrade(strict)).toBe('again');
  });

  it('the same words in an unlisted order are wrong but flagged sameWords', () => {
    const g = gradeSentenceAnswer('Fontos e-mail az.', 'Az e-mail fontos.', false, 'hu', ON);
    expect(g.match).toBe('wrong');
    expect(g.sameWords).toBe(true);
    expect(g.altOrder).toBeUndefined();
  });

  it('a typo in a listed order is not accepted as that order', () => {
    const g = gradeSentenceAnswer('Fontos az e-mial.', 'Az e-mail fontos.', false, 'hu', ON);
    expect(suggestedGrade(g)).not.toBe('good');
    expect(g.altOrder).toBeUndefined();
  });

  it('other words are wrong with no flag', () => {
    const g = gradeSentenceAnswer('Fontos a levél.', 'Az e-mail fontos.', false, 'hu', ON);
    expect(g.match).toBe('wrong');
    expect(g.sameWords).toBeUndefined();
    expect(g.altOrder).toBeUndefined();
  });

  it('is opt-in: without the option the listed order is wrong', () => {
    const g = gradeSentenceAnswer('Fontos az e-mail.', 'Az e-mail fontos.', false, 'hu');
    expect(g.match).toBe('wrong');
    expect(g.sameWords).toBeUndefined();
  });

  it('accepts a prefix alternative', () => {
    const g = gradeSentenceAnswer('Az almát eszem meg.', 'Megeszem az almát.', false, 'hu', ON);
    expect(g.match).toBe('exact');
    expect(g.altOrder).toBe(true);
  });

  it('finds the alternatives when the target is already stripped of its punctuation', () => {
    const g = gradeSentenceAnswer('Fontos az e-mail', 'Az e-mail fontos', false, 'hu', ON);
    expect(g.altOrder).toBe(true);
    expect(g.best).toBe('Az e-mail fontos');
  });

  it('the stored sentence itself is exact with no flag', () => {
    const g = gradeSentenceAnswer('Az e-mail fontos.', 'Az e-mail fontos.', false, 'hu', ON);
    expect(g.match).toBe('exact');
    expect(g.altOrder).toBeUndefined();
    expect(g.sameWords).toBeUndefined();
  });

  it('es, de and en grade exactly as without the option', () => {
    const cases: [string, string, string][] = [
      ['Como en casa.', 'Yo como en casa.', 'es'],
      ['Ich esse zu Hause', 'Ich esse zuhause.', 'de'],
      ['The book is red', 'The red book.', 'en'],
    ];
    for (const [typed, target, lang] of cases) {
      expect(gradeSentenceAnswer(typed, target, false, lang, ON)).toEqual(gradeSentenceAnswer(typed, target, false, lang));
    }
  });
});

describe('sameWordsHu', () => {
  it('same multiset is true, a different word is false', () => {
    expect(sameWordsHu('Fontos az e-mail.', 'Az e-mail fontos.')).toBe(true);
    expect(sameWordsHu('Fontos a levél.', 'Az e-mail fontos.')).toBe(false);
  });

  it('a detached verb prefix counts as the same words', () => {
    expect(sameWordsHu('Az almát eszem meg.', 'Megeszem az almát.')).toBe(true);
  });
});

describe('huAltOrders', () => {
  it('looks up by the normalised key and returns [] for an unknown sentence', () => {
    expect(huAltOrders('az E-mail fontos')).toEqual(['Fontos az e-mail.']);
    expect(huAltOrders('Ismeretlen mondat.')).toEqual([]);
  });
});
