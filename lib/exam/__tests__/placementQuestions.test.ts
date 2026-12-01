// The placement questions are built from the real data/words-open set and the grammar
// lessons of each level, in both directions.

import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicItem, type PcicLevel, type PcicTarget } from '@/data/pcic';
import {
  PLACEMENT_PATTERN,
  buildPlacementQuestion,
  isCognatePair,
  placementLevels,
  placementPoolFor,
  placementQuestionKey,
  type PlacementPool,
  type PlacementQuestion,
} from '../placementQuestions';

const norm = (text: string) => text.trim().toLowerCase();

afterEach(() => setPcicTarget('es'));

describe('placementLevels', () => {
  it('en→es, es→en and hu→en: A1-C1 (every level has a deck)', () => {
    setPcicTarget('es');
    expect(placementLevels()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
    setPcicTarget('en');
    expect(placementLevels()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
    setPcicTarget('en', 'hu');
    expect(placementLevels()).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
  });
});

describe('buildPlacementQuestion: word question', () => {
  const cases: [PcicTarget, PcicLevel][] = [];
  for (const target of ['es', 'en'] as const) {
    setPcicTarget(target);
    for (const level of PCIC_LEVELS) if (pcicItemsForLevel(level).length > 0) cases.push([target, level]);
  }
  setPcicTarget('es');

  it.each(cases)('%s %s: every word of the level makes a good question: 4 different answers, one right, never two right answers', (target, level) => {
    setPcicTarget(target);
    const items = pcicItemsForLevel(level);
    const pool: PlacementPool = { items, gaps: [] };
    const used = new Set<string>();
    let built = 0;
    for (let guard = 0; guard < items.length + 5; guard++) {
      const q = buildPlacementQuestion({ level, position: 0, target, pool, used, seed: 7 });
      if (!q) break;
      expect(q.kind).toBe('word');
      if (q.kind !== 'word') break;
      const item = items.find((i) => i.id === q.itemId) as PcicItem;
      const meaning = target === 'es' ? item.en : item.es;
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map(norm)).size).toBe(4);
      expect(q.options[q.correctIndex]).toBe(meaning.trim());
      // The meaning of another word with the same spelling cannot be a trap (it would also be a correct answer).
      const homographMeanings = items
        .filter((i) => i.id !== item.id && norm((target === 'es' ? i.es : i.en).split(' / ')[0]) === norm(q.word))
        .map((i) => norm(target === 'es' ? i.en : i.es));
      for (const [i, option] of q.options.entries()) {
        if (i !== q.correctIndex) expect(homographMeanings).not.toContain(norm(option));
      }
      used.add(placementQuestionKey(q));
      built++;
    }
    // The last few words lack enough traps only when the pool is almost empty; here (nearly) all of the level's words become questions.
    // Cognate words (looks like its meaning) are skipped, see isCognatePair.
    const source = target === 'es' ? 'en' : 'es';
    const askable = items.filter((i) => !isCognatePair((target === 'es' ? i.es : i.en).split(' / ')[0], target === 'es' ? i.en : i.es, target, source));
    expect(built).toBeGreaterThanOrEqual(askable.length - 5);
    expect(used.size).toBe(built);
  });

  it('for a slash-separated target-language form the first alternative is the asked word', () => {
    setPcicTarget('es');
    const pool: PlacementPool = {
      items: [
        { id: 'x1', es: 'el carro / el coche', en: 'the car', kind: 'phrase', section: '', order: 1, pos: 'noun' },
        { id: 'x2', es: 'la casa', en: 'the house', kind: 'phrase', section: '', order: 2, pos: 'noun' },
        { id: 'x3', es: 'el libro', en: 'the book', kind: 'phrase', section: '', order: 3, pos: 'noun' },
        { id: 'x4', es: 'la mesa', en: 'the table', kind: 'phrase', section: '', order: 4, pos: 'noun' },
      ],
      gaps: [],
    };
    const used = new Set<string>();
    const words: string[] = [];
    for (let i = 0; i < 4; i++) {
      const q = buildPlacementQuestion({ level: 'A1', position: 0, target: 'es', pool, used, seed: 3 });
      expect(q?.kind).toBe('word');
      if (q?.kind !== 'word') return;
      words.push(q.word);
      used.add(placementQuestionKey(q));
    }
    expect(words).toContain('el carro');
    expect(words).not.toContain('el carro / el coche');
  });

  it('the same seed gives the same question, a different seed a different one', () => {
    setPcicTarget('es');
    const pool = placementPoolFor('A2', 'es');
    const input = { level: 'A2' as const, position: 0, target: 'es' as const, pool, used: new Set<string>() };
    expect(buildPlacementQuestion({ ...input, seed: 11 })).toEqual(buildPlacementQuestion({ ...input, seed: 11 }));
    const seeds = new Set(Array.from({ length: 20 }, (_, i) => placementQuestionKey(buildPlacementQuestion({ ...input, seed: i })!)));
    expect(seeds.size).toBeGreaterThan(5);
  });
});

describe('isCognatePair', () => {
  it('a word that looks like its meaning is a cognate', () => {
    expect(isCognatePair('imponer', 'to impose', 'es', 'en')).toBe(true);
    expect(isCognatePair('atribuir', 'to attribute', 'es', 'en')).toBe(true);
    expect(isCognatePair('mencionar', 'to mention', 'es', 'en')).toBe(true);
    expect(isCognatePair('el chocolate', 'chocolate', 'es', 'en')).toBe(true);
  });

  it('different words, and short words, are not', () => {
    expect(isCognatePair('perro', 'dog', 'es', 'en')).toBe(false);
    expect(isCognatePair('sí', 'yes', 'es', 'en')).toBe(false);
    expect(isCognatePair('mesa', 'table', 'es', 'en')).toBe(false);
    expect(isCognatePair('y', 'and', 'es', 'en')).toBe(false);
  });

  it('works for another pair (hu target, en source)', () => {
    expect(isCognatePair('kávé', 'coffee', 'hu', 'en')).toBe(false);
  });
});

describe('buildPlacementQuestion: grammar and order', () => {
  it('the order of one step: word, grammar, word, grammar, word, grammar', () => {
    expect([...PLACEMENT_PATTERN]).toEqual(['word', 'gap', 'word', 'gap', 'word', 'gap']);
  });

  it('on the A1 (es) step the grammar places have a gap sentence, every question different', () => {
    setPcicTarget('es');
    const pool = placementPoolFor('A1', 'es');
    expect(pool.gaps.length).toBeGreaterThan(10);
    const used = new Set<string>();
    const kinds: string[] = [];
    // Four steps' worth (24) of questions on the same level.
    for (let n = 0; n < 24; n++) {
      const q = buildPlacementQuestion({ level: 'A1', position: n % 6, target: 'es', pool, used, seed: 5 }) as PlacementQuestion;
      expect(q).toBeDefined();
      kinds.push(q.kind);
      if (q.kind === 'gap') {
        expect(q.sentence).toContain('___');
        expect(q.options.length).toBeGreaterThanOrEqual(2);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(q.options.length);
      }
      used.add(placementQuestionKey(q));
    }
    expect(kinds.slice(0, 6)).toEqual([...PLACEMENT_PATTERN]);
    expect(used.size).toBe(24);
  });

  it('a whole B2 run (es, en source) asks no cognate word question', () => {
    setPcicTarget('es');
    const pool = placementPoolFor('B2', 'es');
    const used = new Set<string>();
    let words = 0;
    for (let n = 0; n < 24; n++) {
      const q = buildPlacementQuestion({ level: 'B2', position: n % 6, target: 'es', pool, used, seed: 3 }) as PlacementQuestion;
      if (q.kind === 'word') {
        words += 1;
        const item = pool.items.find((i) => i.id === q.itemId)!;
        expect(isCognatePair(q.word, q.options[q.correctIndex], 'es', 'en')).toBe(false);
        expect(item).toBeDefined();
      }
      used.add(placementQuestionKey(q));
    }
    expect(words).toBeGreaterThanOrEqual(10);
  });

  it('grammar comes from all written lessons of the level regardless of whether the lesson is DONE', () => {
    setPcicTarget('es');
    const topics = new Set(placementPoolFor('A1', 'es').gaps.map((g) => g.topicId));
    expect(topics.size).toBeGreaterThan(3);
  });

  it('if the level has no grammar, a word comes at the grammar place too', () => {
    setPcicTarget('es');
    const pool: PlacementPool = { items: placementPoolFor('A1', 'es').items, gaps: [] };
    const q = buildPlacementQuestion({ level: 'A1', position: 1, target: 'es', pool, used: new Set(), seed: 2 });
    expect(q?.kind).toBe('word');
  });

  it('when the supply has run out, undefined', () => {
    const q = buildPlacementQuestion({ level: 'A1', position: 0, target: 'es', pool: { items: [], gaps: [] }, used: new Set(), seed: 1 });
    expect(q).toBeUndefined();
  });

  it('every level has a grammar supply or the word supply fills in (es and en)', () => {
    for (const target of ['es', 'en'] as const) {
      setPcicTarget(target);
      for (const level of placementLevels()) {
        const pool = placementPoolFor(level, target);
        const q = buildPlacementQuestion({ level, position: 1, target, pool, used: new Set(), seed: 4 });
        expect(q).toBeDefined();
      }
    }
  });
});
