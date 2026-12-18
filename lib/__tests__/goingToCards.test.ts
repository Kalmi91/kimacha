import a2 from '@/data/words/en/a2.json';

// FB842: the card "vas a (+inf)" (you) had the example "¿Van a venir...?" (they). A going-to card's own form must be
// the form its example sentence uses.
describe('going-to cards', () => {
  const FORM = /^(no )?(voy|vas|va|vamos|van) a\b/i;
  const cards = (a2 as { id: number; es: string; sentence_es: string }[]).filter((w) => FORM.test(w.es));
  it('has cards to check', () => expect(cards.length).toBeGreaterThan(10));
  it.each(cards.map((w) => [w.id, w.es, w.sentence_es] as const))('%s %s: the example uses the same form', (_id, es, sentence) => {
    const form = (es.match(FORM)![0]).toLowerCase().replace(/^no /, '');
    expect(sentence.toLowerCase()).toContain(form);
  });
});
