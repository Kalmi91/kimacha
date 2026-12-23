import { arrangeQueue, emptyFatigue, type FatigueOptions } from '@/lib/learn/fatigue';
import { applyLearnResume, buildLearnResume } from '@/lib/learnResume';
import { pickLearnSession, requeueAfterGrade, restoreReturnTimers, REVIEWS_BEFORE_NEW, type QueuedSm2Card } from '@/lib/pcicSession';
import { sm2NewCard, sm2Review, type Sm2Card, type Sm2Grade } from '@/lib/sm2';

// Kálmán 2026-12-22: "if I have five words to study, if I miss four in a row, I want the fifth to come, not the four".
const DAY = '2026-12-22';
const DELAY = 60;
const review = (id: string, over: Partial<QueuedSm2Card> = {}): QueuedSm2Card =>
  ({ ...sm2NewCard(id), state: 'review', interval: 3, due: '2026-12-01', lastReview: '2026-11-28', introducedAt: '2026-11-20', reps: 3, ...over });
const missed = (id: string, returnAt?: number): QueuedSm2Card => ({ ...sm2NewCard(id), state: 'learning', due: DAY, lastReview: DAY, introducedAt: DAY, returnAt });
const fresh = (id: string): QueuedSm2Card => sm2NewCard(id);
const ids = (q: QueuedSm2Card[]) => q.map((c) => c.itemId);
const base: FatigueOptions = { tiredButton: false, missCap: false };
const session: FatigueOptions = { ...base, detector: false, mixNew: true, newGap: REVIEWS_BEFORE_NEW };

// The Learn session on the real queue functions, wired as usePcicSession does it (load, grade, reopen).
class Session {
  cards = new Map<string, Sm2Card>();
  queue: QueuedSm2Card[] = [];
  shown: string[] = [];
  now = Date.UTC(2026, 11, 22, 18);
  constructor(readonly level: string, readonly order: string[], reviews: QueuedSm2Card[] = [], readonly limit = 5) {
    for (const c of reviews) this.cards.set(c.itemId, c);
    this.open();
  }
  open(snapshot = false) {
    const saved = snapshot ? buildLearnResume(this.queue, DAY, this.level, null) : null;
    const picked = restoreReturnTimers(pickLearnSession([...this.cards.values()], this.order,
      { srsDay: DAY, calendarDay: DAY, newLimit: this.limit, noPileUp: true, newAmongReviews: true, parked: [] }), DAY);
    const restored = applyLearnResume(picked, saved, DAY, this.level);
    const keepFirst = saved !== null && restored[0]?.itemId === saved.order[0];
    this.queue = arrangeQueue(restored, DAY, emptyFatigue(DAY), { ...session, keepFirst });
  }
  grade(g: Sm2Grade, seconds: number) {
    const head = this.queue[0];
    this.shown.push(head.itemId);
    this.now += seconds * 1000;
    const next = sm2Review(head, g, DAY, DAY);
    const { returnAt: _old, ...bare } = next;
    this.cards.set(head.itemId, g === 'again' ? { ...bare, returnAt: this.now + DELAY * 1000 } : bare);
    this.queue = arrangeQueue(requeueAfterGrade(this.queue, next, DAY, g, this.now, DELAY), DAY, emptyFatigue(DAY), session);
  }
}
const five = (level: string) => Array.from({ length: 5 }, (_, i) => `${level.toLowerCase()}-w${i}`);

describe.each(['A1', 'A2', 'B1', 'B2', 'C1'])('five new words from zero on %s', (level) => {
  const words = five(level);

  it.each([1, 5, 20, 59, 60, 61, 300])('four misses in a row, %i s each: the fifth word is next', (seconds) => {
    const s = new Session(level, words);
    for (let i = 0; i < 4; i++) s.grade('again', seconds);
    expect(s.shown).toEqual(words.slice(0, 4));
    expect(s.queue[0].itemId).toBe(words[4]);
  });

  it.each([5, 20, 90])('the missed words return only after the fifth, in the order they were missed (%i s)', (seconds) => {
    const s = new Session(level, words);
    for (let i = 0; i < 5; i++) s.grade('again', seconds);
    for (let i = 0; i < 5; i++) s.grade('good', seconds);
    expect(s.shown).toEqual([...words, ...words]);
    expect(s.queue).toEqual([]);
  });

  it('missing everything rotates through all five, never the same word twice in a row', () => {
    const s = new Session(level, words);
    for (let i = 0; i < 15; i++) s.grade('again', 20);
    expect(s.shown).toEqual([...words, ...words, ...words]);
  });

  it.each([true, false])('a reopen after every miss changes nothing (order snapshot saved: %s)', (snapshot) => {
    const s = new Session(level, words);
    for (let i = 0; i < 4; i++) {
      s.grade('again', 90);
      s.open(snapshot);
    }
    expect(s.shown).toEqual(words.slice(0, 4));
    expect(s.queue[0].itemId).toBe(words[4]);
  });
});

describe('with due reviews', () => {
  const words = five('B1');

  it('the reviews first run out, then a missed new word waits for every unseen one', () => {
    const s = new Session('B1', words, [review('r0'), review('r1')]);
    s.grade('good', 20);
    s.grade('good', 20);
    for (let i = 0; i < 4; i++) s.grade('again', 90);
    expect(s.shown).toEqual(['r0', 'r1', ...words.slice(0, 4)]);
    expect(s.queue[0].itemId).toBe(words[4]);
  });

  it('while reviews are due the 2026-12-18 rule stands: the next new word waits for the missed one, which never comes straight back', () => {
    const s = new Session('B1', words, Array.from({ length: 40 }, (_, i) => review(`r${i}`)));
    for (let i = 0; i < 30; i++) s.grade(s.queue[0].state === 'review' ? 'good' : 'again', 20);
    expect(s.shown.slice(0, 6)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', words[0]]);
    expect(new Set(s.shown.filter((id) => id.startsWith('b1')))).toEqual(new Set([words[0]]));
    expect(s.shown.some((id, i) => i > 0 && id === s.shown[i - 1])).toBe(false);
  });

  it.each([5, 20, 90])('a stubborn old word does not hold the new ones back (%i s)', (seconds) => {
    const s = new Session('B1', words, [review('r0')]);
    const seenNew = () => [...new Set(s.shown.filter((id) => id.startsWith('b1')))];
    for (let i = 0; i < 20 && seenNew().length < 5; i++) s.grade('again', seconds);
    expect(seenNew()).toEqual(words);
    expect(s.shown.filter((id) => id.startsWith('b1'))).toEqual(words);
  });
});

describe('arrangeQueue around a missed new word', () => {
  const day = emptyFatigue(DAY);

  it('puts the missed word behind the unseen ones, with an expired timer or none', () => {
    for (const at of [undefined, 1, Date.now() + 60000]) {
      expect(ids(arrangeQueue([missed('m0', at), fresh('n0'), fresh('n1')], DAY, day, base))).toEqual(['n0', 'n1', 'm0']);
    }
  });
  it('is a no-op when nothing was missed, or no unseen word is left', () => {
    const plain = [fresh('n0'), review('r0')];
    expect(arrangeQueue(plain, DAY, day, base)).toBe(plain);
    const done = [missed('m1'), missed('m0')];
    expect(arrangeQueue(done, DAY, day, base)).toBe(done);
  });
  it('holds the unseen words behind the missed one while a due review is left', () => {
    expect(ids(arrangeQueue([review('r0'), fresh('n0'), review('r1'), missed('m0', 1)], DAY, day, base))).toEqual(['r0', 'r1', 'm0', 'n0']);
  });
  it('does not treat a missed old word as a missed new word', () => {
    const q = [{ ...missed('x'), introducedAt: '2026-12-01' }, fresh('n0')];
    expect(arrangeQueue(q, DAY, day, base)).toBe(q);
  });
  it('a word missed after midnight in a session left open waits too', () => {
    expect(ids(arrangeQueue([{ ...missed('m0', 1), introducedAt: '2026-12-23' }, fresh('n0')], DAY, day, base))).toEqual(['n0', 'm0']);
  });
  it('keeps the card on screen when keepFirst is set', () => {
    const keep = { ...session, keepFirst: true };
    expect(ids(arrangeQueue([missed('m0'), missed('m1'), fresh('n0')], DAY, day, keep))).toEqual(['m0', 'n0', 'm1']);
    expect(ids(arrangeQueue([fresh('n0'), missed('m0'), fresh('n1')], DAY, day, keep))).toEqual(['n0', 'n1', 'm0']);
    expect(ids(arrangeQueue([fresh('n0'), review('r0'), missed('m0'), fresh('n1')], DAY, day, { ...base, keepFirst: true }))).toEqual(['n0', 'r0', 'm0', 'n1']);
  });
  it('a parked missed word is gone from the queue', () => {
    expect(ids(arrangeQueue([missed('m0'), fresh('n0')], DAY, { ...day, parked: ['m0'] }, { ...base, missCap: true }))).toEqual(['n0']);
  });
  it('tired mode: due reviews, then the missed word and the unseen ones; without due reviews the unseen ones come first', () => {
    const tired = { ...day, tired: true };
    const opts = { ...session, tiredButton: true };
    expect(ids(arrangeQueue([review('r0'), fresh('n0'), missed('m0', 1)], DAY, tired, opts))).toEqual(['r0', 'm0', 'n0']);
    expect(ids(arrangeQueue([missed('m0', 1), fresh('n0'), fresh('n1')], DAY, tired, opts))).toEqual(['n0', 'n1', 'm0']);
  });
});
