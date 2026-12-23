// orderNewWords (lib/learn/newWordOrder.ts) only reorders: on random queues no card is lost or doubled.
import type { QueuedSm2Card } from '@/lib/pcicSession';
import { sm2NewCard } from '@/lib/sm2';
import { orderNewWords } from '../newWordOrder';

const DAY = '2026-12-22';
let seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)];

const queueOf = (): QueuedSm2Card[] =>
  Array.from({ length: Math.floor(rnd() * 13) }, (_, i) => {
    const state = pick(['new', 'learning', 'review'] as const);
    return { ...sm2NewCard(`w${i}`), state, introducedAt: state === 'new' ? null : pick(['2026-12-01', DAY]) };
  });

it('200 random queues: a permutation, the shown card stays, missed new words go last when no review is left', () => {
  let missedLast = 0;
  for (let round = 0; round < 200; round++) {
    const queue = queueOf();
    const keepFirst = rnd() < 0.5;
    const out = orderNewWords(queue, DAY, keepFirst, (q) => q);
    expect([round, out.map((c) => c.itemId).sort()]).toEqual([round, queue.map((c) => c.itemId).sort()]);
    if (keepFirst && queue.length) expect(out[0]).toBe(queue[0]);
    const tail = out.slice(keepFirst ? 1 : 0);
    const missed = tail.filter((c) => c.state === 'learning' && c.introducedAt === DAY);
    if (missed.length && queue.some((c) => c.state === 'new') && !queue.some((c) => c.state === 'review')) {
      expect([round, tail.slice(-missed.length)]).toEqual([round, missed]);
      missedLast++;
    }
  }
  expect(missedLast).toBeGreaterThan(5);
});
