// The es Big test items about the closed past (es-bt-a2-49..52): the key is the only valid option. A perfect ("he ido",
// "hemos ido") is a correct answer to "Nunca ___ al mar" (it never happened up to now), so it must not be a distractor there.
import data from '@/data/grammar/big-test/es.json';

type Item = { id: string; lines: string[]; options: string[]; correct: number };
const items = (data as { items: Item[] }).items;
const byId = (id: string): Item => items.find((i) => i.id === id)!;
const PERFECT = /^(he|has|ha|hemos|han) /;

describe('es Big test: closed-past items have exactly one valid option', () => {
  it('"Nunca ___ al mar, pero quiero ir": the key is "fui" and no option is a present perfect', () => {
    const it51 = byId('es-bt-a2-51');
    expect(it51.options[it51.correct]).toBe('fui');
    expect(it51.options.filter((o) => PERFECT.test(o))).toEqual([]);
  });

  it('items 49..52: four distinct options; a closed time marker (ayer, anoche, el año pasado) has no perfect in the key', () => {
    for (const id of ['es-bt-a2-49', 'es-bt-a2-50', 'es-bt-a2-51', 'es-bt-a2-52']) {
      const item = byId(id);
      expect(item.options).toHaveLength(4);
      expect(new Set(item.options).size).toBe(4);
      expect(PERFECT.test(item.options[item.correct])).toBe(false);
    }
  });
});
