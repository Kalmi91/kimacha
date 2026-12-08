import { buildGrammarRound } from '../grammarChoice';
import { getGrammarTopic, isFormItem } from '../content';

const SEEDS = Array.from({ length: 30 }, (_, i) => 1000 + i * 7919);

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

describe('shuffleForms (opt-in per lesson)', () => {
  it('gustar: same set, some seed reorders, same seed same order', () => {
    const authored = authoredFormIds('es', 'gustar');
    expect(authored.length).toBeGreaterThan(1);
    let differs = false;
    for (const seed of SEEDS) {
      const ids = formIds('es', 'gustar', seed);
      expect([...ids].sort()).toEqual([...authored].sort());
      expect(formIds('es', 'gustar', seed)).toEqual(ids);
      if (ids.join() !== authored.join()) differs = true;
    }
    expect(differs).toBe(true);
  });

  it('gustar: the form items stay one block at the same place', () => {
    const t = getGrammarTopic('es', 'gustar')!;
    const authored = authoredFormIds('es', 'gustar');
    for (const seed of SEEDS) {
      const kinds = buildGrammarRound(t, seed).map((r) => ((r.item as { kind?: string }).kind === 'form' ? 'F' : 'x'));
      const first = kinds.indexOf('F');
      expect(kinds.slice(first, first + authored.length).every((k) => k === 'F')).toBe(true);
      expect(kinds.filter((k) => k === 'F').length).toBe(authored.length);
      const noShuffle = buildGrammarRound({ ...t, shuffleForms: undefined } as never, seed).map((r) =>
        (r.item as { kind?: string }).kind === 'form' ? 'F' : 'x'
      );
      expect(noShuffle.indexOf('F')).toBe(first);
    }
  });

  it('ser-estar (no flag): authored order for every seed', () => {
    const authored = authoredFormIds('es', 'ser-estar');
    expect(authored.length).toBeGreaterThan(1);
    for (const seed of SEEDS) expect(formIds('es', 'ser-estar', seed)).toEqual(authored);
  });
});
