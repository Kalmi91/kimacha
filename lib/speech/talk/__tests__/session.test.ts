import { addHeard, applyReply, closeTask, endTalk, needsMoreDue, newTalk, nextTask, restore, serialize, talkMinutes, TALK_LIMITS, withDueOffset, type TalkPrefs, type TalkState } from '../session';
import type { TalkFocus, TalkItem, TalkItemKind, TalkMaterial, TalkReply } from '../types';

const it_ = (kind: TalkItemKind, id: string): TalkItem => ({ kind, id, text: `${kind}-${id}`, gloss: `g-${id}` });
const list = (kind: TalkItemKind, n: number, tag = ''): TalkItem[] => Array.from({ length: n }, (_, i) => it_(kind, `${tag}${i}`));
const material = (over: Partial<TalkMaterial> = {}): TalkMaterial => ({
  sure: list('sure', 12), due: list('due', 12), hard: list('hard', 12, 'h'), mistakes: list('mistake', 12), grammar: list('grammar', 12),
  tenses: [], level: 'A1', ...over,
});
const prefs = (focus: TalkFocus): TalkPrefs => ({ focus, model: 'fast', voice: 'better', blind: false });
const info = (done = true): TalkReply => ({ verdict: 'info', done, say: 'Vale.', newWords: [] });
const T0 = 1_000_000;

// Runs n learner turns, each answered by a done:true info reply; returns the kinds the engine chose (the open item first).
function run(focus: TalkFocus, m: TalkMaterial, n: number) {
  let s = newTalk(focus, m, null, prefs(focus), T0);
  const tasks = [];
  let r = nextTask(s, m);
  tasks.push(r.task);
  s = applyReply(r.state, info(false), T0);
  for (let i = 0; i < n; i++) {
    s = addHeard(s, `frase ${i}`, T0 + (i + 1) * 1000);
    r = nextTask(s, m);
    tasks.push(r.task);
    s = applyReply(r.state, info(true), T0 + (i + 1) * 1000);
  }
  return { s, tasks };
}
const kindsAfterWarm = (focus: TalkFocus, m: TalkMaterial, count: number) => {
  const { s } = run(focus, m, 10);
  const out: TalkItemKind[] = [];
  let st: TalkState = s;
  for (let i = 0; i < count; i++) {
    out.push(st.current!.kind);
    st = addHeard(st, 'x', T0 + 100000 + i);
    const r = nextTask(st, m);
    st = applyReply(r.state, info(true), T0 + 100000 + i);
  }
  return out;
};

describe('warm-up (R4)', () => {
  it('uses only sure words at level 1 for the first 10 learner turns', () => {
    const { tasks } = run('mixed', material(), 9);
    for (const t of tasks) {
      expect(t.level).toBe(1);
      expect(t.item?.kind).toBe('sure');
      expect(t.next?.kind ?? 'sure').toBe('sure');
    }
    expect(tasks[0].phase).toBe('open');
    expect(tasks[0].step).toBe(1);
  });
  it('starts from the head of the due list when there is no sure word', () => {
    const { tasks } = run('words', material({ sure: [] }), 3);
    expect(tasks[0].kind).toBe('due');
    expect(tasks[0].item?.id).toBe('0');
    expect(tasks[0].level).toBe(1);
  });
});

describe('pattern after the warm-up (R5)', () => {
  it('mixed: due, hard, sure, due, mistake, sure, grammar, due, sure', () => {
    expect(kindsAfterWarm('mixed', material(), 9)).toEqual(['due', 'hard', 'sure', 'due', 'mistake', 'sure', 'grammar', 'due', 'sure']);
  });
  it('words, mistakes and grammar rows', () => {
    expect(kindsAfterWarm('words', material(), 6)).toEqual(['due', 'due', 'sure', 'hard', 'due', 'sure']);
    expect(kindsAfterWarm('mistakes', material(), 6)).toEqual(['mistake', 'mistake', 'sure', 'hard', 'mistake', 'sure']);
    expect(kindsAfterWarm('grammar', material(), 6)).toEqual(['grammar', 'grammar', 'sure', 'due', 'grammar', 'sure']);
  });
  it('is level 2 after the warm-up', () => {
    const { s } = run('words', material(), 10);
    expect(nextTask(s, material()).task.level).toBe(2);
  });
  it('an empty kind gives way to the next one in the row', () => {
    const kinds = kindsAfterWarm('mixed', material({ hard: [] }), 3);
    expect(kinds).toEqual(['due', 'due', 'sure']);
  });
  it('without any N item it is sure, without anything it is free', () => {
    const onlySure = kindsAfterWarm('mixed', material({ due: [], hard: [], mistakes: [], grammar: [] }), 3);
    expect(onlySure).toEqual(['sure', 'sure', 'sure']);
    const none = kindsAfterWarm('mixed', material({ sure: [], due: [], hard: [], mistakes: [], grammar: [] }), 2);
    expect(none).toEqual(['free', 'free']);
  });
});

describe('items and the step (R8)', () => {
  const m = material();
  const start = () => {
    let s = newTalk('words', m, null, prefs('words'), T0);
    s = applyReply(nextTask(s, m).state, info(false), T0);
    return s;
  };
  it('ok and fix verdicts land on the AI turn', () => {
    let s = addHeard(start(), 'hola', T0 + 1000);
    s = applyReply(nextTask(s, m).state, { verdict: 'ok', done: false, say: 'Bien.', newWords: [] }, T0 + 1000);
    expect(s.turns[s.turns.length - 1].verdict).toBe('ok');
    s = addHeard(s, 'hola', T0 + 2000);
    s = applyReply(nextTask(s, m).state, { verdict: 'fix', done: false, say: 'No. Repítelo.', newWords: [], err: { wrong: 'a', meant: 'b', correct: 'c', why: 'd' } }, T0 + 2000);
    expect(s.turns[s.turns.length - 1].verdict).toBe('fix');
    expect(s.errors).toHaveLength(1);
    expect(s.errors[0].turn).toBe(2);
    expect(s.errors[0].itemKey).toBe('sure:0');
    expect(s.turns[s.turns.length - 1].err).toBeUndefined();
  });
  it('the step moves only on ok or info; fix and unclear keep it', () => {
    let s = addHeard(start(), 'a', T0 + 1000);
    let r = nextTask(s, m);
    expect(r.task.step).toBe(2);
    s = applyReply(r.state, { verdict: 'fix', done: false, say: 'x', newWords: [], err: { wrong: 'a', meant: 'b', correct: 'c', why: 'd' } }, T0 + 1000);
    s = addHeard(s, 'b', T0 + 2000);
    r = nextTask(s, m);
    expect(r.task.step).toBe(2);
    s = applyReply(r.state, { verdict: 'unclear', done: false, say: 'x', newWords: [] }, T0 + 2000);
    s = addHeard(s, 'c', T0 + 3000);
    r = nextTask(s, m);
    expect(r.task.step).toBe(2);
    s = applyReply(r.state, { verdict: 'ok', done: false, say: 'Bien.', newWords: [] }, T0 + 3000);
    expect(nextTask(addHeard(s, 'd', T0 + 4000), m).task.step).toBe(3);
  });
  it('the item changes only on done or at the turn cap, then the next item is current at step 1', () => {
    let s = start();
    const first = s.current!.item!.id;
    s = addHeard(s, 'a', T0 + 1000);
    const r = nextTask(s, m);
    const upcoming = r.task.next!;
    s = applyReply(r.state, { verdict: 'ok', done: false, say: 'Bien.', newWords: [] }, T0 + 1000);
    expect(s.current!.item!.id).toBe(first);
    s = addHeard(s, 'b', T0 + 2000);
    s = applyReply(nextTask(s, m).state, { verdict: 'ok', done: true, say: 'Bien.', newWords: [] }, T0 + 2000);
    expect(s.current!.item!.id).toBe(upcoming.item!.id);
    expect(s.current!.step).toBe(1);
    expect(s.current!.learnerTurns).toBe(0);
  });
  it('lastTurn at the cap closes the item even if the AI says not done', () => {
    let s = start();
    const first = s.current!.item!.id;
    for (let i = 0; i < TALK_LIMITS.itemTurnCap.word; i++) {
      s = addHeard(s, `t${i}`, T0 + (i + 1) * 1000);
      const r = nextTask(s, m);
      const last = i === TALK_LIMITS.itemTurnCap.word - 1;
      expect(r.task.lastTurn === true).toBe(last);
      s = applyReply(r.state, { verdict: 'unclear', done: false, say: 'x', newWords: [] }, T0 + (i + 1) * 1000);
    }
    expect(s.current!.item!.id).not.toBe(first);
  });
  it('nextTask called twice gives the same result and does not move the pattern', () => {
    const s = addHeard(start(), 'a', T0 + 1000);
    expect(nextTask(s, m)).toEqual(nextTask(s, m));
    expect(nextTask(s, m).state.slot).toBe(s.slot);
  });
  it('a word never comes twice, even as due and hard; sure restarts after it runs out', () => {
    const same = it_('due', 'x');
    const mm = material({ sure: list('sure', 2), due: [same], hard: [{ ...same, kind: 'hard' }], mistakes: [], grammar: [] });
    const keys: string[] = [];
    let s = newTalk('words', mm, null, prefs('words'), T0);
    let r = nextTask(s, mm);
    s = applyReply(r.state, info(false), T0);
    for (let i = 0; i < 16; i++) {
      keys.push(`${s.current!.kind}:${s.current!.item?.id ?? ''}`);
      s = addHeard(s, 'x', T0 + i);
      r = nextTask(s, mm);
      s = applyReply(r.state, info(true), T0 + i);
    }
    expect(keys.filter((k) => k.endsWith(':x'))).toHaveLength(1);
    expect(keys.filter((k) => k === 'sure:0').length).toBeGreaterThan(1);
  });
});

describe('time and storage', () => {
  const m = material();
  it('a 5 minute pause counts as 60 seconds', () => {
    let s = applyReply(nextTask(newTalk('words', m, null, prefs('words'), T0), m).state, info(false), T0);
    s = addHeard(s, 'hola', T0 + 300_000);
    expect(s.seconds).toBe(60);
    s = addHeard(s, 'otra', T0 + 300_000 - 5000);
    expect(s.seconds).toBe(60);
    expect(talkMinutes({ ...s, seconds: 125 })).toBe(2);
  });
  it('empty text changes nothing, long text is cut', () => {
    const s = newTalk('words', m, null, prefs('words'), T0);
    expect(addHeard(s, '   ', T0 + 1)).toBe(s);
    expect(addHeard(s, 'a'.repeat(500), T0 + 1).turns[0].text).toHaveLength(300);
  });
  it('serialize and restore round trip; old, ended and bad input is null (R14)', () => {
    let s = applyReply(nextTask(newTalk('mixed', m, { memo: 'ayer' }, prefs('mixed'), T0), m).state, info(false), T0 + 1);
    s = addHeard(s, 'hola', T0 + 2000);
    expect(restore(serialize(s), T0 + 3000)).toEqual(s);
    expect(restore(serialize(s), s.updatedAt + 12 * 3600 * 1000 + 1)).toBeNull();
    expect(restore(serialize(s), s.updatedAt + 11 * 3600 * 1000)).not.toBeNull();
    expect(restore(serialize({ ...s, ended: true }), T0 + 3000)).toBeNull();
    expect(restore(serialize({ ...s, v: 2 as unknown as 1 }), T0 + 3000)).toBeNull();
    expect(restore('{nope', T0)).toBeNull();
  });
  it('endTalk fills the log and ends the state', () => {
    let s = applyReply(nextTask(newTalk('mixed', m, null, prefs('mixed'), T0), m).state, info(false), T0);
    s = addHeard(s, 'hola', T0 + 1000);
    s = applyReply(nextTask(s, m).state, { verdict: 'fix', done: true, say: 'No. Repítelo.', newWords: [], err: { wrong: 'a', meant: 'b', correct: 'c', why: 'd' } }, T0 + 1000);
    expect(closeTask(s).phase).toBe('close');
    const { state, log } = endTalk(s, { verdict: 'info', done: true, say: 'Resumen.', newWords: [], memo: 'hablamos' }, T0 + 2000);
    expect(state.ended).toBe(true);
    expect(log.errors).toHaveLength(1);
    expect(log.words.length).toBeGreaterThan(0);
    expect(new Set(log.words).size).toBe(log.words.length);
    expect(log.summary).toBe('Resumen.');
    expect(log.focus).toBe('mixed');
    expect(state.memo).toBe('hablamos');
  });
  it('needsMoreDue turns true at 80% used; withDueOffset sets the offset', () => {
    const mm = material({ due: list('due', 5) });
    let s = newTalk('words', mm, null, prefs('words'), T0);
    expect(needsMoreDue(s, mm)).toBe(false);
    s = { ...s, used: ['w:0', 'w:1', 'w:2', 'w:3'] };
    expect(needsMoreDue(s, mm)).toBe(true);
    expect(withDueOffset(s, 25).dueOffset).toBe(25);
  });
});
