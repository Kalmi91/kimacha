import { addHeard, applyReply, newTalk, nextTask, serialize } from '../session';
import type { TalkItem, TalkMaterial } from '../types';

const long = (c: string, n: number) => c.repeat(n);
const items = (kind: TalkItem['kind'], n: number): TalkItem[] =>
  Array.from({ length: n }, (_, i) => ({ kind, id: `${kind}-id-${i}`, text: long('w', 30), gloss: long('g', 40), note: long('n', 120) }));

describe('limits (R21)', () => {
  it('stays inside every bound after 150 learner and 150 AI turns of maximal text', () => {
    const m: TalkMaterial = {
      sure: items('sure', 15), due: items('due', 100), hard: items('hard', 100), mistakes: items('mistake', 100), grammar: items('grammar', 100), tenses: [], level: 'A1',
    };
    let s = newTalk('mixed', m, { memo: long('m', 300) }, { focus: 'mixed', model: 'fast', voice: 'better', blind: false }, 0);
    s = applyReply(nextTask(s, m).state, { verdict: 'info', done: false, say: long('s', 400), newWords: [] }, 0);
    for (let i = 1; i <= 150; i++) {
      s = addHeard(s, long('h', 500), i * 1000);
      const r = nextTask(s, m);
      s = applyReply(r.state, {
        verdict: 'fix', done: true, say: long('s', 400), memo: long('m', 300),
        newWords: [1, 2, 3].map((k) => ({ word: long('w', 30), gloss: long(`g${k}`, 20) })),
        err: { wrong: long('w', 300), meant: long('m', 300), correct: long('c', 300), why: long('y', 300) },
      }, i * 1000 + 500);
    }
    expect(s.learnerTurns).toBe(150);
    expect(s.turns.length).toBeLessThanOrEqual(60);
    expect(s.errors.length).toBeLessThanOrEqual(40);
    expect(s.used.length).toBeLessThanOrEqual(200);
    expect(serialize(s).length).toBeLessThanOrEqual(60000);
  });
});

describe('limits with retries and level changes (R21)', () => {
  it('150 turns of mixed ok and fix keep the retry queue at 10 and the state under 60000 characters', () => {
    const m: TalkMaterial = {
      sure: items('sure', 15), due: items('due', 100), hard: items('hard', 100), mistakes: items('mistake', 100), grammar: items('grammar', 100), tenses: [], level: 'A1',
    };
    let s = newTalk('mixed', m, { memo: long('m', 300), open: Array.from({ length: 8 }, (_, i) => ({ why: long('w', 120), correct: long(`c${i}`, 40) })) }, { focus: 'mixed', model: 'fast', voice: 'better', blind: false }, 0);
    s = applyReply(nextTask(s, m).state, { verdict: 'info', done: false, say: long('s', 400), newWords: [] }, 0);
    const levels = new Set<number>();
    let maxRetry = 0;
    for (let i = 1; i <= 150; i++) {
      s = addHeard(s, long('h', 500), i * 1000);
      const r = nextTask(s, m);
      const fix = i % 7 < 3;
      s = applyReply(r.state, {
        verdict: fix ? 'fix' : 'ok', done: true, say: long('s', 400), newWords: [],
        ...(fix ? { err: { wrong: long('w', 300), meant: long('m', 300), correct: long('c', 300), why: long('y', 300) } } : {}),
      }, i * 1000 + 500);
      levels.add(s.level);
      maxRetry = Math.max(maxRetry, s.retry.length);
      expect(s.retry.length).toBeLessThanOrEqual(10);
      expect(serialize(s).length).toBeLessThanOrEqual(60000);
    }
    expect(levels.size).toBeGreaterThan(1);
    expect(maxRetry).toBeGreaterThan(0);
  });
});
