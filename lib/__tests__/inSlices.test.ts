import { findPcicItem, levelOfItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { atOnce, inSlices } from '@/lib/inSlices';
import { vocabularyOf } from '@/lib/sentenceGrow';
import { buildSentenceQueue, deckSteps } from '@/lib/sentenceTab';
import { sm2NewCard } from '@/lib/sm2';

function* count(to: number): Generator<void, number> {
  let n = 0;
  while (n < to) {
    n++;
    yield;
  }
  return n;
}

it('gives the same as in one go, and lets others in between', async () => {
  let between = 0;
  const timer = setInterval(() => between++, 0);
  const slow = function* () {
    for (let i = 0; i < 6; i++) {
      const end = Date.now() + 5;
      while (Date.now() < end);
      yield;
    }
    return 'done';
  };
  await expect(inSlices(slow(), 5)).resolves.toBe('done');
  clearInterval(timer);
  expect(between).toBeGreaterThan(1);
  await expect(inSlices(count(5000))).resolves.toBe(5000);
  expect(atOnce(count(7))).toBe(7);
});

it('an error in a step reaches the caller', async () => {
  const broken = function* (): Generator<void, void> {
    throw new Error('no');
  };
  await expect(inSlices(broken())).rejects.toThrow('no');
});

describe('the words worked up before', () => {
  beforeAll(() => setPcicTarget('es', 'en'));
  const learned = (count: number) => pcicItemsForLevel('A1').slice(0, count).map((i) => ({ ...sm2NewCard(i.id), state: 'review' as const, reps: 1, interval: 3, due: '2026-12-30', lastReview: '2026-12-27' }));

  it('a sentence gets the same words from the deck made before', () => {
    const base = { target: 'es' as const, cards: learned(400), items: pcicItemsForLevel('A1').slice(0, 200), findItem: findPcicItem, levelOf: levelOfItem, today: '2026-12-31' };
    const queue = buildSentenceQueue(base);
    expect(queue.length).toBeGreaterThan(5);
    expect(buildSentenceQueue({ ...base, deck: atOnce(deckSteps(base)) })).toEqual(queue);
  });

  it.each([300, 200, 100])('the vocabulary is the same with the one of 200 words before it (%i words)', (count) => {
    const next = pcicItemsForLevel('A2');
    const before = { cards: learned(200), vocab: vocabularyOf(learned(200), next, findPcicItem) };
    const [own, fresh] = [vocabularyOf(learned(count), next, findPcicItem, new Set(), 'es', before), vocabularyOf(learned(count), next, findPcicItem)];
    expect(new Set(own.known)).toEqual(fresh.known);
    expect(new Set(own.wider)).toEqual(fresh.wider);
    expect(own.soon).toEqual(fresh.soon);
  });
});
