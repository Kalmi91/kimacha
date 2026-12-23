import type { BigTestItem, BigTestLevel } from '@/lib/grammar/bigTest';

// Data guard for the German and Hungarian Big test pools (data/grammar/big-test/de.json, hu.json): ids, topics of the
// language's own syllabus at the same level, the shape of each kind, enough topics and items, the spread of the right answers.
interface Pool {
  lang: string;
  version: number;
  items: BigTestItem[];
}
interface Syllabus {
  topics: { id: string; level: string }[];
}
const POOLS: [string, Pool, Syllabus, string][] = [
  ['de', require('@/data/grammar/big-test/de.json'), require('@/data/grammar/syllabus-de.json'), 'nominalstil-verbalstil'],
  ['hu', require('@/data/grammar/big-test/hu.json'), require('@/data/grammar/syllabus-hu.json'), 'hivatalos-stilus'],
];
const LEVELS: BigTestLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];
const unique = (xs: string[]) => new Set(xs).size === xs.length;

describe.each(POOLS)('Big test data (%s)', (lang, data, syllabus, registerTopic) => {
  const at = (level: BigTestLevel) => data.items.filter((it) => it.level === level);

  it('is the pool of its language, in level order, with ids numbered per level', () => {
    expect(data.lang).toBe(lang);
    expect(data.version).toBe(1);
    expect(data.items.map((it) => it.level)).toEqual(LEVELS.flatMap((l) => Array(at(l).length).fill(l)));
    for (const level of LEVELS) {
      at(level).forEach((it, i) => expect(it.id).toBe(`${lang}-bt-${level.toLowerCase()}-${String(i + 1).padStart(2, '0')}`));
    }
  });

  it('names a syllabus topic of the same level and a correct index in range', () => {
    const levelOf = new Map(syllabus.topics.map((tp) => [tp.id, tp.level]));
    for (const it of data.items) {
      expect({ id: it.id, level: levelOf.get(it.topic) }).toEqual({ id: it.id, level: it.level });
      expect(Number.isInteger(it.correct) && it.correct >= 0 && it.correct <= (it.kind === 'which' ? 1 : 3)).toBe(true);
      expect(it.why.trim().length).toBeGreaterThan(0);
    }
  });

  it('shapes each kind: four distinct options, exactly one blank', () => {
    for (const it of data.items) {
      if (it.kind === 'which') {
        expect(it.lines).toHaveLength(2);
        expect(it.lines[0]).not.toBe(it.lines[1]);
        continue;
      }
      expect({ id: it.id, options: it.options.length, unique: unique(it.options) }).toEqual({ id: it.id, options: 4, unique: true });
      if (it.kind === 'gap') {
        expect(it.lines.length === 1 || it.lines.length === 2).toBe(true);
        expect({ id: it.id, parts: it.lines.join('\n').split('___').length }).toEqual({ id: it.id, parts: 2 });
      } else {
        expect(it.topic).toBe(registerTopic);
      }
    }
  });

  it('has at least 12 topics per level (all of them where the syllabus has fewer) with at least 4 items each', () => {
    for (const level of LEVELS) {
      const used = new Map<string, number>();
      for (const it of at(level)) used.set(it.topic, (used.get(it.topic) ?? 0) + 1);
      const available = syllabus.topics.filter((tp) => tp.level === level).length;
      expect({ level, topics: used.size >= Math.min(12, available) }).toEqual({ level, topics: true });
      for (const [topic, count] of used) expect({ topic, enough: count >= 4 }).toEqual({ topic, enough: true });
    }
  });

  it('mixes the kinds from B2 up only', () => {
    for (const level of ['A1', 'A2', 'B1'] as const) expect(at(level).every((it) => it.kind === 'gap')).toBe(true);
    for (const level of ['B2', 'C1'] as const) expect(at(level).some((it) => it.kind === 'which')).toBe(true);
    expect(at('C1').some((it) => it.kind === 'register')).toBe(true);
  });

  it('does not stack the right answer on one position among the choice items of a level', () => {
    for (const level of LEVELS) {
      const counts = [0, 0, 0, 0];
      const choice = at(level).filter((it) => it.kind !== 'which');
      for (const it of choice) counts[it.correct]++;
      expect({ level, tooMany: counts.some((c) => c > Math.ceil(choice.length * 0.35)) }).toEqual({ level, tooMany: false });
    }
  });
});
