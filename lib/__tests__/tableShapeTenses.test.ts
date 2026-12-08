import { splitStemEnding } from '../grammar/tableShape';

describe('splitStemEnding, regular forms of every simple tense', () => {
  const splits: [string, string, string, string][] = [
    ['hablé', 'hablar', 'habl', 'é'],
    ['comí', 'comer', 'com', 'í'],
    ['vivieron', 'vivir', 'viv', 'ieron'],
    ['hablaba', 'hablar', 'habl', 'aba'],
    ['comíamos', 'comer', 'com', 'íamos'],
    ['hablaré', 'hablar', 'hablar', 'é'],
    ['comerían', 'comer', 'comer', 'ían'],
    ['vivirá', 'vivir', 'vivir', 'á'],
    ['hable', 'hablar', 'habl', 'e'],
    ['coman', 'comer', 'com', 'an'],
    ['hablara', 'hablar', 'habl', 'ara'],
    ['comiéramos', 'comer', 'com', 'iéramos'],
    ['me levanté', 'levantarse', 'me levant', 'é'],
  ];
  it.each(splits)('splits %s (%s)', (form, inf, stem, ending) => {
    expect(splitStemEnding(form, inf)).toEqual({ stem, ending });
  });

  const irregular: [string, string][] = [
    ['soy', 'ser'], ['tengo', 'tener'], ['voy', 'ir'],
    ['tuve', 'tener'], ['hice', 'hacer'], ['pidió', 'pedir'], ['durmió', 'dormir'],
    ['fui', 'ir'], ['iba', 'ir'], ['vio', 'ver'], ['tendré', 'tener'], ['haré', 'hacer'],
    ['querré', 'querer'], ['diría', 'decir'], ['tuviera', 'tener'], ['sea', 'ser'],
    ['vaya', 'ir'], ['pueda', 'poder'], ['llegué', 'llegar'], ['leyó', 'leer'],
    ['me acuesto', 'acostarse'],
  ];
  it.each(irregular)('returns null for %s (%s)', (form, inf) => {
    expect(splitStemEnding(form, inf)).toBeNull();
  });
});
