import { countLearned } from '../pcicStats';

// the level card counts the learned words.
describe('countLearned', () => {
  const card = (over: Partial<import('../sm2').Sm2Card>) =>
    ({ itemId: 'x', state: 'new', step: 0, interval: 0, ease: 2.5, due: '2026-09-30', lapses: 0, ...over }) as import('../sm2').Sm2Card;

  it('a word past the learning steps (review) and one marked known by hand also count, new and learning ones do not', () => {
    const cards = [
      card({ itemId: 'a', state: 'review', interval: 1 }),
      card({ itemId: 'b', state: 'review', interval: 30 }),
      card({ itemId: 'c', state: 'new', known: true }),
      card({ itemId: 'd', state: 'learning' }),
      card({ itemId: 'e', state: 'new' }),
    ];
    expect(countLearned(cards)).toBe(3);
  });
});
