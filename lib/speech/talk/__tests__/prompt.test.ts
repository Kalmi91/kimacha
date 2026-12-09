import { buildDirective, buildMessages, buildSystem, TALK_HISTORY_TURNS, type TalkTask } from '../prompt';
import { TALK_RULES } from '../rules';
import type { TalkItem, TalkMaterial, TalkTurn } from '../types';

const word = (text: string, gloss: string): TalkItem => ({ kind: 'due', id: text, text, gloss });
const material = (over: Partial<TalkMaterial> = {}): TalkMaterial => ({
  sure: [], due: [], hard: [], mistakes: [], grammar: [], tenses: ['presente'], level: 'A1', ...over,
});
const base: TalkTask = { phase: 'item', level: 2, step: 1 };

describe('TALK_RULES (R6, R12)', () => {
  it('is long enough to be cached and holds the key rules', () => {
    expect(TALK_RULES.length).toBeGreaterThanOrEqual(2400);
    expect(TALK_RULES).toContain('María');
    expect(TALK_RULES).toContain('Repítelo');
    expect(TALK_RULES).toMatch(/at most 2 sentences/);
    expect(TALK_RULES).toMatch(/never a joke in a correction/i);
    expect(TALK_RULES).toMatch(/no politics, no religion, no sex/);
    expect(TALK_RULES).toContain('vosotros');
  });
});

describe('buildSystem', () => {
  it('returns two cached blocks, the first is the rules', () => {
    const sys = buildSystem(material(), null, 'hu');
    expect(sys).toHaveLength(2);
    expect(sys[0].text).toBe(TALK_RULES);
    for (const b of sys) expect(b.cache_control).toEqual({ type: 'ephemeral' });
  });
  it('puts level, language, tenses and at most 15 sure words in block 2', () => {
    const sure = Array.from({ length: 20 }, (_, i) => word(`w${i}`, `g${i}`));
    const t = buildSystem(material({ sure, tenses: ['presente', 'indefinido'] }), null, 'hu')[1].text;
    expect(t).toContain('A1');
    expect(t).toContain('hu');
    expect(t).toContain('indefinido');
    expect(t).toContain('w14 = g14');
    expect(t).not.toContain('w15');
  });
  it('lists a sure word without gloss and says present only without tenses', () => {
    const t = buildSystem(material({ sure: [{ kind: 'sure', id: 'a', text: 'solo' }], tenses: [] }), null, 'en')[1].text;
    expect(t).toContain('solo');
    expect(t).toContain('present only');
  });
  it('holds the memo only when there is one', () => {
    expect(buildSystem(material(), { memo: 'hablamos de Cortés' }, 'en')[1].text).toContain('hablamos de Cortés');
    expect(buildSystem(material(), null, 'en')[1].text).not.toMatch(/memo/i);
  });
});

describe('buildDirective', () => {
  it('starts with TAREA:', () => {
    expect(buildDirective(base)).toMatch(/^TAREA:/);
  });
  it('step 1 of a word says the word in a sentence, then asks for a repeat', () => {
    const d = buildDirective({ ...base, kind: 'due', item: word('manejar', 'drive') });
    expect(d).toContain('manejar');
    expect(d).toContain('drive');
    expect(d.indexOf('ONE short sentence')).toBeLessThan(d.indexOf('repeat'));
    expect(d).not.toContain('Judge the learner');
  });
  it('step 2 and 3 of a word judge and move on', () => {
    const it = word('manejar', 'drive');
    const d2 = buildDirective({ ...base, kind: 'hard', item: it, step: 2 });
    expect(d2).toContain('(step 1)');
    expect(d2).toContain('sentence of their own');
    const d3 = buildDirective({ ...base, kind: 'sure', item: it, step: 3 });
    expect(d3).toContain('done=true');
  });
  it('the three levels differ', () => {
    const l = ([1, 2, 3] as const).map((level) => buildDirective({ ...base, level }));
    expect(new Set(l).size).toBe(3);
  });
  it('a next item puts its word into the text', () => {
    const d = buildDirective({ ...base, kind: 'due', item: word('manejar', 'drive'), next: { kind: 'due', item: word('celular', 'phone') } });
    expect(d).toContain('celular');
    expect(d).toContain('at most 2 sentences');
  });
  it('lastTurn asks for done=true', () => {
    expect(buildDirective({ ...base, kind: 'due', item: word('a', 'b'), lastTurn: true })).toContain('done=true');
  });
  it('covers mistake, grammar, retry, free', () => {
    const m = buildDirective({ ...base, kind: 'mistake', item: { kind: 'mistake', id: 'm', text: 'yo soy', gloss: 'I am', note: 'ser' } });
    expect(m).toContain('yo soy');
    expect(m).toContain('ser');
    const g1 = buildDirective({ ...base, kind: 'grammar', item: { kind: 'grammar', id: 'g', text: 'indefinido' } });
    expect(g1).toContain('rule in one sentence');
    const g2 = buildDirective({ ...base, kind: 'grammar', step: 2, item: { kind: 'grammar', id: 'g', text: 'indefinido' } });
    expect(g2).toContain('quiz with 3 options');
    const r = buildDirective({ ...base, kind: 'retry', retryWhy: 'ser vs estar', retryCorrect: 'estoy bien' });
    expect(r).toContain('ser vs estar');
    expect(r).toContain('NEW sentence');
    expect(buildDirective({ ...base, kind: 'free' })).toContain('Free talk');
  });
  it('covers open (with and without kind) and close', () => {
    const o = buildDirective({ ...base, phase: 'open', kind: 'sure', item: word('hola', 'hi') });
    expect(o).toContain('Opening');
    expect(o).toContain('hola');
    expect(buildDirective({ ...base, phase: 'open', item: word('hola', 'hi') })).toContain('First item: "hola"');
    expect(buildDirective({ ...base, phase: 'open', item: { kind: 'sure', id: 'x', text: 'adiós' } })).toContain('adiós');
    const c = buildDirective({ ...base, phase: 'close' });
    expect(c).toContain('CIERRE');
    expect(c).toContain('memo');
  });
});

describe('buildMessages', () => {
  const turn = (i: number, who: 'ai' | 'me'): TalkTurn => ({ who, text: `t${i}`, at: i });
  it('keeps at most 16 messages and starts with a user message', () => {
    const turns = Array.from({ length: 30 }, (_, i) => turn(i, i % 2 === 0 ? 'ai' : 'me'));
    const m = buildMessages(turns, 'TAREA: x');
    expect(m.length).toBeLessThanOrEqual(TALK_HISTORY_TURNS + 1);
    expect(m[0].role).toBe('user');
  });
  it('appends the directive to the last user message', () => {
    const m = buildMessages([turn(0, 'ai'), turn(1, 'me')], 'TAREA: x');
    expect(m).toHaveLength(1);
    expect(m[0].content).toBe('t1\n\nTAREA: x');
  });
  it('makes a new user message when the last is the assistant or there is none', () => {
    expect(buildMessages([turn(0, 'me'), turn(1, 'ai')], 'D')).toEqual([
      { role: 'user', content: 't0' },
      { role: 'assistant', content: 't1' },
      { role: 'user', content: 'D' },
    ]);
    expect(buildMessages([], 'D')).toEqual([{ role: 'user', content: 'D' }]);
  });
});
