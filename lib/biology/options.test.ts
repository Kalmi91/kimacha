import { buildOptions, optionText } from './options';
import { splitMeanings } from './match';
import type { BioWord } from './types';

const mk = (id: string, hu: string, pos = 'sust'): BioWord => ({ id, es: `el ${id}`, hu, pos, tipo: 'eco', ej: '' });

const deck: BioWord[] = [
  mk('a', 'faj, fajta'),
  mk('b', 'növény'),
  mk('c', 'állat'),
  mk('d', 'talaj'),
  mk('e', 'víz'),
  mk('f', 'fajta'), // shares a meaning with a
  mk('g', 'faj'), // same text as a's first meaning
  mk('h', 'gyorsan', 'adv'),
  mk('i', 'nő', 'verbo'),
];

/** deterministic rng */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

describe('buildOptions', () => {
  it('returns 4 distinct options with exactly the right one', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const opts = buildOptions(deck[0], deck, seeded(seed));
      expect(opts).toHaveLength(4);
      expect(new Set(opts.map((o) => o.text.toLowerCase())).size).toBe(4);
      const right = opts.filter((o) => o.correct);
      expect(right).toHaveLength(1);
      expect(right[0].text).toBe(optionText(deck[0]));
    }
  });

  it('never offers a distractor that shares a meaning with the right word', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const opts = buildOptions(deck[0], deck, seeded(seed));
      const wrong = opts.filter((o) => !o.correct).map((o) => o.text);
      for (const meaning of splitMeanings(deck[0].hu)) expect(wrong).not.toContain(meaning);
    }
  });

  it('prefers the same part of speech', () => {
    const opts = buildOptions(deck[1], deck, seeded(3));
    const texts = opts.map((o) => o.text);
    expect(texts).not.toContain('gyorsan');
    expect(texts).not.toContain('nő');
  });

  it('falls back to other parts of speech when the same one runs out', () => {
    const small = [mk('x', 'kő'), mk('y', 'gyorsan', 'adv'), mk('z', 'nő', 'verbo'), mk('w', 'ég', 'sust'), mk('v', 'fa', 'adj')];
    const opts = buildOptions(small[0], small, seeded(5));
    expect(opts).toHaveLength(4);
    expect(opts.filter((o) => o.correct)).toHaveLength(1);
  });
});
