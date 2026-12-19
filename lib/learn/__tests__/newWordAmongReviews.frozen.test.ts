import { pickLearnSession, requeueAfterGrade, REVIEWS_BEFORE_NEW, type QueuedSm2Card } from '@/lib/pcicSession';
import { arrangeQueue, emptyFatigue } from '@/lib/learn/fatigue';
import { sm2NewCard, sm2Review, type Sm2Card, type Sm2Grade } from '@/lib/sm2';

// Kálmán 2026-12-18: the day's new words must be learnable while reviews are still due; after 5 reviews comes
// 1 new word, and no further new word comes until that one is known. Frozen: this behavior must not disappear again
// (it was lost when "Missed days don't pile up" started hiding the new cards while reviews remained).
const TODAY = '2026-12-18';
const OPTS = { tiredButton: false, missCap: false, detector: false, newGate: true, mixNew: true, newGap: REVIEWS_BEFORE_NEW };

const arrange = (q: QueuedSm2Card[]): QueuedSm2Card[] => arrangeQueue(q, TODAY, emptyFatigue(TODAY), OPTS);

function build(reviews: number, fresh: number, limit: number): QueuedSm2Card[] {
  const cards: Sm2Card[] = Array.from({ length: reviews }, (_, i) => ({
    ...sm2NewCard('r' + i), state: 'review' as const, interval: 3, due: '2026-12-10', lastReview: '2026-12-07', introducedAt: '2026-11-20', reps: 3,
  }));
  const order = Array.from({ length: fresh }, (_, i) => 'n' + i);
  return arrange(pickLearnSession(cards, order, { srsDay: TODAY, calendarDay: TODAY, newLimit: limit, noPileUp: true, newAmongReviews: true }));
}

function grade(queue: QueuedSm2Card[], g: Sm2Grade, step: number): QueuedSm2Card[] {
  return arrange(requeueAfterGrade(queue, sm2Review(queue[0], g, TODAY), TODAY, g, step * 8000, 60));
}

describe('new words come among the reviews (Kálmán 2026-12-18)', () => {
  it('(a) with 20 due reviews and a daily budget of 5, the 6th card is the first new word and only one new word is among the first 6', () => {
    const q = build(20, 10, 5);
    expect(q.slice(0, 5).every((c) => c.state === 'review')).toBe(true);
    expect(q[5].state).toBe('new');
    expect(q.slice(0, 6).filter((c) => c.state === 'new')).toHaveLength(1);
  });

  it('(b) after 5 reviews answered right the new word is at the front of the queue', () => {
    let q = build(20, 10, 5);
    for (let i = 0; i < 5; i++) q = grade(q, 'good', i);
    expect(q[0].state).toBe('new');
  });

  it('(c) a missed new word holds every other new word back until it is answered right', () => {
    let q = build(60, 10, 5);
    let first = '';
    let missed = 0;
    let resolved = false;
    const violations: string[] = [];
    for (let step = 0; step < 40; step++) {
      const head = q[0];
      if (head.state === 'new' || head.introducedAt === TODAY) {
        if (!first) first = head.itemId;
        else if (!resolved && head.itemId !== first && head.state === 'new') violations.push(head.itemId);
      }
      let g: Sm2Grade = 'good';
      if (head.itemId === first && !resolved) {
        if (missed < 2) { g = 'again'; missed++; } else resolved = true;
      }
      q = grade(q, g, step);
    }
    expect(first).not.toBe('');
    expect(missed).toBe(2);
    expect(violations).toEqual([]);
  });

  it('(d) after the first new word is answered right, the next new word comes after exactly 5 reviews', () => {
    let q = build(30, 10, 5);
    for (let i = 0; i < 5; i++) q = grade(q, 'good', i);
    expect(q[0].itemId).toBe('n0');
    q = grade(q, 'good', 5);
    let reviewsBetween = 0;
    let step = 6;
    while (q[0].state !== 'new' && reviewsBetween < 20) {
      q = grade(q, 'good', step++);
      reviewsBetween++;
    }
    expect(q[0].itemId).toBe('n1');
    expect(reviewsBetween).toBe(5);
  });

  it.each([5, 10, 15])('(e) a whole day of right answers brings in exactly the %i new words of the daily budget', (limit) => {
    let q = build(100, 30, limit);
    const seen = new Set<string>();
    for (let step = 0; step < 1000 && q.length > 0; step++) {
      if (q[0].state === 'new') seen.add(q[0].itemId);
      q = grade(q, 'good', step);
    }
    expect(q).toHaveLength(0);
    expect(seen.size).toBe(limit);
  });
});
