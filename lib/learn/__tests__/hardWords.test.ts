import type { AnswerLogEntry } from '@/lib/answerLogFormat';
import { arrangeQueue, emptyFatigue } from '@/lib/learn/fatigue';
import { START_PACE, firstAnswers, gapFromLog, hardWords, orderByDifficulty, paceAfter, type WordPace } from '@/lib/learn/hardWords';
import { requeueAfterGrade, type QueuedSm2Card } from '@/lib/pcicSession';
import { sm2NewCard, sm2Review } from '@/lib/sm2';

const DAY = '2027-01-02';
const review = (itemId: string, lapses: number): QueuedSm2Card => ({ ...sm2NewCard(itemId), state: 'review', reps: 10 + lapses, lapses, interval: 3, due: '2027-01-01', introducedAt: '2026-12-01', lastReview: '2026-12-29' });
const easy = (n: number) => Array.from({ length: n }, (_, i) => review(`e${i}`, 0));
const hard = (n: number) => Array.from({ length: n }, (_, i) => review(`H${i}`, 8));
const fresh = (n: number) => Array.from({ length: n }, (_, i) => sm2NewCard(`N${i}`));
const kinds = (queue: readonly { itemId: string }[]) => queue.map((c) => c.itemId[0]).join('');

/** Plays the queue as the Words tab does; `knows` says which words are answered right. */
function play(queue: QueuedSm2Card[], knows: (c: QueuedSm2Card) => boolean, start: WordPace = START_PACE): string {
  const arrange = (q: QueuedSm2Card[], pace: WordPace) => arrangeQueue(q, DAY, emptyFatigue(DAY), { tiredButton: false, missCap: false, mixNew: true, newGap: 5, pace });
  let pace = start;
  let q = arrange(queue, pace);
  let asked = '';
  for (let now = 0; q.length > 0 && asked.length < 200; now += 20_000) {
    const card = q[0];
    const knew = knows(card);
    asked += knew ? card.itemId[0] : card.itemId[0].toLowerCase() + '!';
    pace = paceAfter(pace, q, card, knew, DAY);
    const grade = knew ? 'good' : 'again';
    q = arrange(requeueAfterGrade(q, sm2Review(card, grade, DAY), DAY, grade, now), pace);
  }
  return asked;
}

describe('the words that are due', () => {
  it('come as four easy ones, then a hard one', () => {
    expect(play([...hard(4), ...easy(16)], () => true)).toBe('eeeeHeeeeHeeeeHeeeeH');
  });
  it('keep their order within the easy ones, and none is lost or doubled', () => {
    const out = orderByDifficulty([...hard(2), ...easy(8)], DAY, START_PACE, 5, false);
    expect(out.filter((c) => c.itemId[0] === 'e').map((c) => c.itemId)).toEqual(easy(8).map((c) => c.itemId));
    expect(new Set(out.map((c) => c.itemId)).size).toBe(10);
  });
  it('take turns with the new words, one hard thing at a time', () => {
    const asked = play([...hard(4), ...easy(36), ...fresh(4)], () => true);
    expect(asked.startsWith('eeeeeNeeeeHeeeeeNeeeeH')).toBe(true);
    expect(asked).not.toMatch(/[HN][HN]/);
    expect(asked).toHaveLength(44);
  });
  it('bring easy ones after a mistake', () => {
    const asked = play([...hard(2), ...easy(20)], (c) => c.itemId !== 'e2');
    expect(asked.startsWith('eee!eeee')).toBe(true);
  });
  it('are left alone when no word ever went wrong', () => {
    const queue = easy(6);
    expect(orderByDifficulty(queue, DAY, START_PACE, 5, false)).toBe(queue);
  });
  it('keep the card on screen', () => {
    const out = orderByDifficulty([...hard(2), ...easy(8)], DAY, START_PACE, 5, true);
    expect(kinds(out)).toBe('HeeeeHeeee');
  });
  it('tired mode keeps its own order', () => {
    const out = arrangeQueue([...hard(1), ...easy(4)], DAY, { ...emptyFatigue(DAY), tired: true }, { tiredButton: true, missCap: false, pace: START_PACE });
    expect(kinds(out)).toBe('eeeeH');
  });
  it('a hard one is one that goes wrong for this learner, at most one in five', () => {
    expect([...hardWords([...hard(10), ...easy(10)], DAY, 4)]).toHaveLength(4);
    expect(hardWords(easy(10), DAY, 4).size).toBe(0);
  });
});

describe('the number of easy ones', () => {
  const entry = (itemId: string, knew: boolean, at: number): AnswerLogEntry => ({ itemId, knew, at, pair: 'es-en', thinkMs: 1 });
  it('leaves out the repeats after a mistake', () => {
    expect(firstAnswers([entry('a', false, 0), entry('b', true, 1), entry('a', false, 2), entry('a', true, 3), entry('a', true, 90_000_000)])).toEqual([false, true, true]);
  });
  it('follows the log', () => {
    expect(gapFromLog([])).toBe(4);
    expect(gapFromLog(Array.from({ length: 30 }, (_, i) => entry(`w${i}`, i % 3 !== 0, i)))).toBe(5);
  });
});
