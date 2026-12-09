import { buildDirective } from '../prompt';
import { addHeard, applyReply, newTalk, nextTask, type TalkPrefs, type TalkState } from '../session';
import type { TalkItem, TalkItemKind, TalkMaterial, TalkReply, TalkVerdict } from '../types';

const it_ = (kind: TalkItemKind, id: string): TalkItem => ({ kind, id, text: `${kind}-${id}`, gloss: `g-${id}` });
const list = (kind: TalkItemKind, n: number): TalkItem[] => Array.from({ length: n }, (_, i) => it_(kind, `${i}`));
const m: TalkMaterial = { sure: list('sure', 40), due: list('due', 40), hard: list('hard', 40), mistakes: list('mistake', 40), grammar: list('grammar', 40), tenses: [], level: 'A1' };
const prefs: TalkPrefs = { focus: 'words', model: 'fast', voice: 'better', blind: false };
const T0 = 1_000_000;
const rep = (verdict: TalkVerdict, done = true): TalkReply => ({
  verdict, done, say: 'x', newWords: [],
  ...(verdict === 'fix' ? { err: { wrong: 'a', meant: 'b', correct: 'c', why: 'd' } } : {}),
});

// Plays the verdicts, one per learner turn; returns the state after each.
function play(verdicts: TalkVerdict[]): TalkState[] {
  let s = applyReply(nextTask(newTalk('words', m, null, prefs, T0), m).state, rep('info', false), T0);
  const out: TalkState[] = [];
  verdicts.forEach((v, i) => {
    s = addHeard(s, `frase ${i}`, T0 + (i + 1) * 1000);
    s = applyReply(nextTask(s, m).state, rep(v), T0 + (i + 1) * 1000);
    out.push(s);
  });
  return out;
}
const warm = (n = 9): TalkVerdict[] => Array.from({ length: n }, () => 'info' as TalkVerdict);

describe('the difficulty follows the answers (R11)', () => {
  it('the warm-up is level 1 and the streak does not count there', () => {
    const states = play(Array.from({ length: 9 }, () => 'ok' as TalkVerdict));
    const last = states[states.length - 1];
    expect(last.level).toBe(2);
    expect(last.streak).toEqual({ ok: 0, fix: 0 });
    expect(nextTask(last, m).task.level).toBe(1);
    expect(nextTask(play(warm(10))[9], m).task.level).toBe(2);
  });
  it('3 ok in a row raise the level by one; the streak and the slot reset', () => {
    const st = play([...warm(), 'ok', 'ok', 'ok']);
    expect(st[10].level).toBe(2);
    expect(st[11].level).toBe(3);
    expect(st[11].streak).toEqual({ ok: 0, fix: 0 });
    expect(st[11].slot).toBe(0);
  });
  it('2 fix in a row lower the level by one', () => {
    const st = play([...warm(), 'fix', 'fix']);
    expect(st[9].level).toBe(2);
    expect(st[10].level).toBe(1);
    expect(st[10].slot).toBe(0);
  });
  it('the level stays between 1 and 3', () => {
    const up = play([...warm(), ...Array.from({ length: 9 }, () => 'ok' as TalkVerdict)]);
    expect(up[up.length - 1].level).toBe(3);
    const down = play([...warm(), ...Array.from({ length: 8 }, () => 'fix' as TalkVerdict)]);
    expect(down[down.length - 1].level).toBe(1);
  });
  it('unclear and info neither count nor reset the streak', () => {
    const st = play([...warm(), 'ok', 'ok', 'unclear', 'info', 'ok']);
    expect(st[st.length - 1].level).toBe(3);
    const mixed = play([...warm(), 'ok', 'ok', 'fix', 'ok']);
    expect(mixed[mixed.length - 1].level).toBe(2);
  });
  it.each([
    [1, 'NSS NSS NSS'],
    [2, 'NNS NNS NNS'],
    [3, 'NNNS NNNS'],
  ])('level %i has the pattern %s', (level, expected) => {
    let s = play(warm(10))[9];
    s = { ...s, level: level as 1 | 2 | 3, slot: 0, nIndex: 0, current: null };
    const out: string[] = [];
    s = nextTask(s, m).state;
    for (let i = 0; i < expected.replace(/ /g, '').length; i++) {
      out.push(s.current!.kind === 'sure' ? 'S' : 'N');
      s = addHeard(s, 'x', T0 + 200000 + i);
      s = applyReply(nextTask(s, m).state, rep('info'), T0 + 200000 + i);
    }
    expect(out.join('')).toBe(expected.replace(/ /g, ''));
  });
  it('the directive text differs per level', () => {
    const texts = ([1, 2, 3] as const).map((level) => buildDirective({ phase: 'item', kind: 'due', item: it_('due', '0'), level, step: 1 }));
    expect(new Set(texts).size).toBe(3);
  });
});
