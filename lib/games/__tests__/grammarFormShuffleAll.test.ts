import { buildGrammarRound } from '../grammarChoice';
import { getGrammarTopic, isFormItem } from '../content';

const SEEDS = Array.from({ length: 30 }, (_, i) => 1000 + i * 7919);
const LESSONS: [string, string][] = [
  ['es', 'ser-estar'],
  ['es', 'gustar'],
  ['de', 'artikel-genus'],
];

function formIds(lang: string, topic: string, seed: number): string[] {
  const t = getGrammarTopic(lang, topic)!;
  return buildGrammarRound(t, seed)
    .filter((r) => isFormItem(r.item as never))
    .map((r) => (r.item as { id: string }).id);
}

function authoredFormIds(lang: string, topic: string): string[] {
  const t = getGrammarTopic(lang, topic)!;
  return (t.items as { id: string; kind?: string }[]).filter((i) => i.kind === 'form').map((i) => i.id);
}

describe.each(LESSONS)('form items are mixed in every lesson: %s/%s', (lang, topic) => {
  it('same set, some seed reorders, same seed same order', () => {
    const authored = authoredFormIds(lang, topic);
    expect(authored.length).toBeGreaterThan(1);
    let differs = false;
    for (const seed of SEEDS) {
      const ids = formIds(lang, topic, seed);
      expect([...ids].sort()).toEqual([...authored].sort());
      expect(formIds(lang, topic, seed)).toEqual(ids);
      if (ids.join() !== authored.join()) differs = true;
    }
    expect(differs).toBe(true);
  });

  it('the form items stay one block at the same place', () => {
    const t = getGrammarTopic(lang, topic)!;
    const authored = authoredFormIds(lang, topic);
    const firsts = new Set<number>();
    for (const seed of SEEDS) {
      const kinds = buildGrammarRound(t, seed).map((r) => ((r.item as { kind?: string }).kind === 'form' ? 'F' : 'x'));
      const first = kinds.indexOf('F');
      firsts.add(first);
      expect(kinds.slice(first, first + authored.length).every((k) => k === 'F')).toBe(true);
      expect(kinds.filter((k) => k === 'F').length).toBe(authored.length);
    }
    expect(firsts.size).toBe(1);
  });
});
