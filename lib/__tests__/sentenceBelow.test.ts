import { findPcicItem, pcicItemsForLevel } from '@/data/pcic';
import { START } from '@/lib/sentenceAdapt';
import { vocabularyWithBelow } from '@/lib/sentenceBelow';
import { GROW_WORDS, buildGrowRound, vocabularyOf, type Vocabulary } from '@/lib/sentenceGrow';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const DAY = '2026-12-28';
const a1 = pcicItemsForLevel('A1');
const a2 = pcicItemsForLevel('A2');
const learned = (id: string): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 2, interval: 3, due: DAY, lastReview: DAY, introducedAt: DAY });
const vocabOf = (cards: readonly Sm2Card[]) => vocabularyOf(cards, a2, findPcicItem);
const roundOf = (cards: readonly Sm2Card[]) => (vocab: Vocabulary) => buildGrowRound({ cards, items: a2, vocab, day: DAY, level: 'A2', adapt: START });

describe('a learner who starts at A2', () => {
  it.each([0, 5, 20, 50, 80])('gets a full round with %i A2 words and no A1 word', (n) => {
    const cards = a2.slice(0, n).map((i) => learned(i.id));
    const vocab = vocabularyWithBelow(cards, a1, vocabOf, roundOf(cards));
    expect(roundOf(cards)(vocab)?.words).toHaveLength(GROW_WORDS);
  });

  it('keeps to the learned words when they fill a round', () => {
    const cards = [...a1, ...a2.slice(0, 50)].map((i) => learned(i.id));
    const own = vocabOf(cards);
    expect(vocabularyWithBelow(cards, a1, vocabOf, roundOf(cards)).known).toEqual(own.known);
    const some = [...a1.slice(0, 300), ...a2.slice(0, 50)].map((i) => learned(i.id));
    expect(vocabularyWithBelow(some, a1, vocabOf, roundOf(some)).known).toEqual(vocabOf(some).known);
  });

  it('has nothing below at the lowest level', () => {
    const own = vocabOf([]);
    expect(vocabularyWithBelow([], [], vocabOf, roundOf([])).known).toEqual(own.known);
  });
});
