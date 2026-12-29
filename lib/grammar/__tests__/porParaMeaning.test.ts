// User feedback row 888 (grammar-small-test:A2:pp-form-04): "Te quiero ___." wanted "para siempre" and nothing said "siempre".
// Every por/para expression gap names what the missing words mean, together with the sentence, in all four languages.
import type { FormItem } from '../lessonTypes';

const DEADLINE = 'pp-form-10'; // the gap is para alone, its sentence decides
const HINT_IN_SENTENCE = ['ppa-form-04', 'ppa-form-08'];

describe.each(['por-para', 'por-para-avanzado'])('%s: the expression gaps', (topic) => {
  const { items } = require(`@/data/games/grammar/es/${topic}.json`) as { items: FormItem[] };
  const side = ['de', 'hu'].map((l) => require(`@/data/games/grammar-${l}/es/${topic}.json`) as Record<string, string>);
  const gaps = items.filter((i) => i.kind === 'form' && i.verb === 'expresión' && i.id !== DEADLINE && !HINT_IN_SENTENCE.includes(i.id));

  it('says the meaning and shows the sentence', () => {
    expect(gaps.length).toBeGreaterThanOrEqual(10);
    for (const { q, person } of gaps) {
      for (const text of [q?.en, q?.es, ...side.map((s) => s[q?.en ?? ''])]) {
        expect(text?.split('\n')).toEqual([expect.stringMatching(/\?$/), person]);
      }
    }
  });
});
