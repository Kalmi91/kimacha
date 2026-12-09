import { addHeard, applyReply, newTalk, nextTask, type TalkPrefs, type TalkState } from '../session';
import type { TalkItem, TalkItemKind, TalkMaterial, TalkReply, TalkVerdict } from '../types';
import type { TalkTask } from '../prompt';

const it_ = (kind: TalkItemKind, id: string): TalkItem => ({ kind, id, text: `${kind}-${id}`, gloss: `g-${id}` });
const list = (kind: TalkItemKind, n: number): TalkItem[] => Array.from({ length: n }, (_, i) => it_(kind, `${i}`));
const m: TalkMaterial = { sure: list('sure', 40), due: list('due', 40), hard: list('hard', 40), mistakes: list('mistake', 40), grammar: list('grammar', 40), tenses: [], level: 'A1' };
const prefs: TalkPrefs = { focus: 'mixed', model: 'fast', voice: 'better', blind: false };
const T0 = 1_000_000;
const ERR = { wrong: 'yo es', meant: 'I am', correct: 'yo soy', why: 'ser con yo' };
const reply = (verdict: TalkVerdict, withErr = false): TalkReply => ({
  verdict, done: true, say: 'x', newWords: [], ...(withErr ? { err: ERR } : {}),
});

// Plays learner turns 1..n; the policy gives the verdict of turn i (it sees the task the engine built for it).
function play(n: number, policy: (i: number, task: TalkTask, s: TalkState) => TalkReply) {
  let s = applyReply(nextTask(newTalk('mixed', m, null, prefs, T0), m).state, { verdict: 'info', done: false, say: 'Hola', newWords: [] }, T0);
  const tasks: TalkTask[] = [];
  for (let i = 1; i <= n; i++) {
    s = addHeard(s, `frase ${i}`, T0 + i * 1000);
    const r = nextTask(s, m);
    tasks.push(r.task);
    s = applyReply(r.state, policy(i, r.task, s), T0 + i * 1000 + 500);
  }
  return { s, tasks };
}
const isRetry = (t: TalkTask) => t.kind === 'retry' || t.next?.kind === 'retry';

describe('a past mistake comes back (R9)', () => {
  it('a fix with err at turn 3 returns as a retry at turn 8, with the reason', () => {
    const { tasks } = play(8, (i) => (i === 3 ? reply('fix', true) : reply('info')));
    expect(tasks.slice(0, 7).some(isRetry)).toBe(false);
    const t = tasks[7];
    expect(isRetry(t)).toBe(true);
    const why = t.kind === 'retry' ? t.retryWhy : t.next?.retryWhy;
    expect(why).toBe('ser con yo');
  });
  it('a fix without err does not queue a retry', () => {
    const { s } = play(4, (i) => (i === 3 ? reply('fix') : reply('info')));
    expect(s.retry).toHaveLength(0);
  });
  it('an ok on the retry resolves the mistake and leaves the queue', () => {
    const { s } = play(9, (i, task) => (i === 3 ? reply('fix', true) : task.kind === 'retry' ? reply('ok') : reply('info')));
    expect(s.errors[0].resolved).toBe(true);
    expect(s.retry).toHaveLength(0);
  });
  it('a fix on the retry queues it again 5 turns later; after 3 tries it drops out unresolved', () => {
    let seenTries = 0;
    const { s } = play(40, (i, task, st) => {
      if (i === 3) return reply('fix', true);
      if (task.kind === 'retry') {
        if (seenTries === 0) {
          expect(st.retry[0].tries).toBe(1);
          seenTries = 1;
        }
        return reply('fix', true);
      }
      return reply('info');
    });
    expect(s.retry).toHaveLength(0);
    expect(s.errors[0].resolved).toBeUndefined();
    expect(seenTries).toBe(1);
  });
  it('after a fix on the retry the row is due again 5 learner turns later with tries 2', () => {
    const { s } = play(9, (i, task) => (i === 3 ? reply('fix', true) : task.kind === 'retry' ? reply('fix', true) : reply('info')));
    expect(s.retry).toHaveLength(1);
    expect(s.retry[0].tries).toBe(2);
    expect(s.retry[0].dueTurn).toBe(9 + 5);
  });
  it('11 mistakes in a row leave 10 in the queue, the oldest fell out', () => {
    const { s } = play(11, (i) => ({ ...reply('fix', true), err: { ...ERR, why: `why${i}` } }));
    expect(s.retry).toHaveLength(10);
    expect(s.retry[0].why).toBe('why2');
  });
  it('a retry never takes a place in the pattern', () => {
    const { s, tasks } = play(8, (i) => (i === 3 ? reply('fix', true) : reply('info')));
    const noRetry = play(8, () => reply('info'));
    expect(tasks.some(isRetry)).toBe(true);
    expect(s.slot).toBe(noRetry.s.slot);
  });
});
