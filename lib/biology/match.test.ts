import { hungarianAnswer, matchHungarian, matchSpanish, splitMeanings } from './match';

describe('splitMeanings', () => {
  it('splits on comma and semicolon and trims', () => {
    expect(splitMeanings('faj, fajta ; típus')).toEqual(['faj', 'fajta', 'típus']);
  });
});

describe('matchHungarian', () => {
  it('accepts any one of the meanings', () => {
    expect(matchHungarian('fajta', 'faj, fajta')).toBe(true);
    expect(matchHungarian('faj', 'faj, fajta')).toBe(true);
    expect(matchHungarian('fa', 'faj, fajta')).toBe(false);
  });

  it('forgives case, and accents unless strict accents is on', () => {
    expect(matchHungarian('NOVENY', 'növény')).toBe(true);
    expect(matchHungarian('noveny', 'növény', true)).toBe(false);
    expect(matchHungarian('növény', 'növény', true)).toBe(true);
  });

  it('accepts the bare word and the bracketed gloss of a meaning', () => {
    expect(matchHungarian('mintanégyzet', 'mintanégyzet (kvadrát)')).toBe(true);
    expect(matchHungarian('kvadrát', 'mintanégyzet (kvadrát)')).toBe(true);
  });

  it('rejects an empty answer', () => {
    expect(matchHungarian('  ', 'faj')).toBe(false);
  });
});

describe('matchSpanish', () => {
  it('needs the article of a noun and forgives case and (not strict) accents', () => {
    expect(matchSpanish('el habitat', 'el hábitat')).toBe(true);
    expect(matchSpanish('EL HÁBITAT', 'el hábitat')).toBe(true);
    expect(matchSpanish('el habitat', 'el hábitat', true)).toBe(false);
    expect(matchSpanish('hábitat', 'el hábitat')).toBe(false);
  });
});

describe('hungarianAnswer', () => {
  it('lists every meaning', () => {
    expect(hungarianAnswer({ id: 'x', es: 'la especie', hu: 'faj;fajta', pos: 'sust', tipo: 'eco', ej: '' })).toBe('faj, fajta');
  });
});
