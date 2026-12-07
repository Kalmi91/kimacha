// The pure side of the A1 intro card: when it shows, and what its three sides hold for every language pair.
import { pcicItemsForLevel, setPcicTarget, type PcicItem, type PcicTarget } from '@/data/pcic';
import type { Lang } from '@/lib/languagePair';
import { introSides, shouldIntro } from '../introCard';

describe('shouldIntro', () => {
  it('shows only at level A1, only on a new card, only with the switch on', () => {
    expect(shouldIntro('A1', 'new', true)).toBe(true);
    for (const level of ['A2', 'B1', 'B2', 'C1'] as const) expect(shouldIntro(level, 'new', true)).toBe(false);
    for (const state of ['learning', 'review'] as const) expect(shouldIntro('A1', state, true)).toBe(false);
    expect(shouldIntro('A1', undefined, true)).toBe(false);
    expect(shouldIntro('A1', 'new', false)).toBe(false);
  });

  it('is for words and phrases, a whole-sentence card keeps the typing card', () => {
    expect(shouldIntro('A1', 'new', true, 'word')).toBe(true);
    expect(shouldIntro('A1', 'new', true, 'phrase')).toBe(true);
    expect(shouldIntro('A1', 'new', true, 'sentence')).toBe(false);
  });
});

const LANGS: Lang[] = ['en', 'es', 'hu', 'de'];
const PAIRS = LANGS.flatMap((target) => LANGS.filter((source) => source !== target).map((source) => [source, target] as const));

describe('introSides over the 12 pairs', () => {
  it('there are 12 pairs', () => {
    expect(PAIRS).toHaveLength(12);
  });

  it.each(PAIRS)('%s to %s: every A1 card has a word and a translation, the example is there or skipped', (source, target) => {
    setPcicTarget(target as PcicTarget, source);
    const items = pcicItemsForLevel('A1');
    expect(items.length).toBeGreaterThan(100);
    let withExample = 0;
    let withoutExample = 0;
    for (const item of items) {
      const sides = introSides(item, target, source);
      expect(sides).not.toBeNull();
      expect(sides!.word.trim().length).toBeGreaterThan(0);
      expect(sides!.translation.trim().length).toBeGreaterThan(0);
      if (sides!.example) {
        withExample++;
        expect(sides!.example.text.trim().length).toBeGreaterThan(0);
        expect(sides!.example.translation.trim().length).toBeGreaterThan(0);
      } else {
        withoutExample++;
      }
    }
    expect(withExample).toBeGreaterThan(withoutExample);
  });

  it('a card with no example sentence has side data without one; the image comes through when the card has it', () => {
    const base: PcicItem = { id: 'x', es: 'sí', en: 'yes', kind: 'word', section: '', order: 1 };
    expect(introSides(base, 'es', 'en')).toEqual({ word: 'sí', translation: 'yes', example: undefined, image: undefined });
    const image = { source: 1, width: 4, height: 3 } as unknown as NonNullable<PcicItem['image']>;
    const full = introSides({ ...base, exampleEs: 'Sí, claro.', exampleEn: 'Yes, of course.', image }, 'es', 'en');
    expect(full).toEqual({ word: 'sí', translation: 'yes', example: { text: 'Sí, claro.', translation: 'Yes, of course.' }, image });
  });

  it('a card with an example in only one language shows no half sentence', () => {
    const half: PcicItem = { id: 'y', es: 'sí', en: 'yes', kind: 'word', section: '', order: 1, exampleEs: 'Sí, claro.' };
    expect(introSides(half, 'es', 'en')?.example).toBeUndefined();
  });
});
