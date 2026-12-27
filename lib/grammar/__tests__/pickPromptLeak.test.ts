// User feedback FB862/FB863 (grammar:por-para:drill:pick-13 / pick-15): "the question already contains the exact answer".
// A pick item shows only its prompt (the rule text, or the sentence) and asks for its category; the prompt must not repeat the category's name.
import { A2_TOPICS, resolveA2, type A2PickItem } from '../a2Practice';
import { plainMarkup } from '../a2Markup';
import { textOf, type PText } from '../lessonPractice';

/** Leaks in other lessons that were there before FB862/FB863 (the number after pick-): the list may only shrink. */
const KNOWN: Record<string, number[]> = {
  'combinacion-pronombres': [0, 1, 11, 2, 3, 4, 5, 6, 7, 8],
  'comparativos-superlativos': [13, 14, 16],
  'cuantificadores': [16, 17, 18],
  'diminutivos': [13, 14, 15, 16],
  'futuro-simple': [14],
  'imperativo-afirmativo': [11, 15],
  'imperativo-pronombres': [10, 11, 8, 9],
  'indefinidos': [15, 16],
  'numerales-ordinales': [17, 19],
  'pronombres-preposicion': [0, 1, 11, 2, 3, 4, 5, 6, 7, 8],
  'saber-conocer': [7],
  'verbos-como-gustar': [8, 9],
  'verbos-reflexivos': [10],
};

const LANGS = ['en', 'hu', 'de'] as const;
const norm = (s: string): string => s.toLowerCase();
/** The category name and each comma-separated part of it ("goal, receiver, deadline"). */
const answerParts = (name: string): string[] => [name, ...name.split(',')].map((p) => norm(p.trim())).filter((p) => p.length > 1);

/** "topic:pick-N" of every pick item whose prompt contains its category name in any language. */
function leaks(): string[] {
  const out = new Set<string>();
  for (const topic of A2_TOPICS) {
    const practice = resolveA2(topic);
    const a2 = practice?.a2;
    const pick = practice?.exercises.find((e) => e.id === 'pick');
    if (!a2 || !pick) continue;
    for (const item of pick.items as unknown as A2PickItem[]) {
      for (const lang of LANGS) {
        const prompt = norm('rule' in item ? textOf(item.rule as PText, lang) : plainMarkup(item.sentence));
        const options = 'rule' in item ? undefined : item.options;
        const answer = textOf(options ? a2.reasons![options[0]] : a2.cats[item.cat].name, lang);
        if (answerParts(answer).some((p) => prompt.includes(p))) out.add(`${topic}:${item.id}`);
      }
    }
  }
  return [...out];
}

describe('pick items do not show their answer in the prompt', () => {
  it('por-para: no prompt contains the name of its category (case-insensitive)', () => {
    expect(leaks().filter((k) => k.startsWith('por-para:'))).toEqual([]);
  });

  it('no lesson gets a new leak, and the old ones are all on the list', () => {
    const known = Object.entries(KNOWN).flatMap(([topic, ns]) => ns.map((n) => `${topic}:pick-${n}`));
    expect(leaks().filter((k) => !k.startsWith('por-para:')).sort()).toEqual(known.sort());
  });
});
