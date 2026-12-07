// "I learned it" on the A1 intro card: the word enters review at 2 days, then the normal good steps give 4, 8, 16 ...
import { addDays, sm2MarkLearned, sm2MarkKnown, sm2NewCard, sm2Review } from '../sm2';

const DAY = '2026-12-07';

describe('sm2MarkLearned', () => {
  it('puts a new card into review, due in 2 days, introduced today, not known', () => {
    const next = sm2MarkLearned(sm2NewCard('o1'), DAY, DAY);
    expect(next).toMatchObject({ itemId: 'o1', state: 'review', step: 0, interval: 2, ease: 2.0, due: addDays(DAY, 2), lastReview: DAY, introducedAt: DAY });
    expect(next.known).toBeUndefined();
  });

  it('counts in today\'s budget by the calendar day, and keeps a day it was already introduced', () => {
    expect(sm2MarkLearned(sm2NewCard('o1'), '2026-12-05', DAY)).toMatchObject({ introducedAt: DAY, lastReview: DAY, due: '2026-12-07' });
    const seen = { ...sm2NewCard('o2'), introducedAt: '2026-12-01' };
    expect(sm2MarkLearned(seen, DAY, DAY).introducedAt).toBe('2026-12-01');
  });

  it('is followed by 4, 8, 16, 32 days with the existing good branch', () => {
    let card = sm2MarkLearned(sm2NewCard('o1'), DAY, DAY);
    const gaps: number[] = [];
    let today = card.due;
    for (let i = 0; i < 4; i++) {
      card = sm2Review(card, 'good', today);
      gaps.push(card.interval);
      today = card.due;
    }
    expect(gaps).toEqual([4, 8, 16, 32]);
  });

  it('does not touch the other schedulers: sm2MarkKnown and a typed good on a new card stay as they were', () => {
    expect(sm2MarkKnown(sm2NewCard('o1'), DAY, DAY)).toMatchObject({ interval: 60, known: true, ease: 2.5, introducedAt: null });
    expect(sm2Review(sm2NewCard('o1'), 'good', DAY)).toMatchObject({ state: 'review', interval: 1, ease: 2.5 });
    expect(sm2Review(sm2NewCard('o1'), 'again', DAY)).toMatchObject({ state: 'learning', due: DAY });
  });

  it('a wrong answer on the first typed review drops the ease and the interval the existing way', () => {
    const learned = sm2MarkLearned(sm2NewCard('o1'), DAY, DAY);
    expect(sm2Review(learned, 'again', learned.due)).toMatchObject({ state: 'learning', interval: 1, ease: 1.8, lapses: 1 });
  });
});
