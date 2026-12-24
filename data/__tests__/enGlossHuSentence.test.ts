// The Sentences tab shows the Hungarian gloss sentence as the prompt and builds the English one from tiles,
// so the two must say the same thing.

type EnCard = { id: number; sentence_en: string };
type GlossCard = { k: number; sentence_hu?: string };

const cards = require('@/data/words/en/a0.json') as EnCard[];
const gloss = require('@/data/words/en/gloss-hu/a0.json') as GlossCard[];

describe('the Hungarian prompt of an English A0 sentence', () => {
  it('card 5800 "Hi, how are you?" asks for that sentence in Hungarian', () => {
    expect(cards.find((c) => c.id === 5800)?.sentence_en).toBe('Hi, how are you?');
    expect(gloss.find((g) => g.k === 5800)?.sentence_hu).toBe('Szia, hogy vagy?');
  });
});
