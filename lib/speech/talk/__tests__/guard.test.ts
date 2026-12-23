import { guardRepeat } from '../guard';
import type { TalkTask } from '../prompt';
import type { TalkState } from '../session';
import type { TalkReply, TalkTurn } from '../types';

const ok: TalkReply = { say: 'Bien. Di una frase con cinco.', verdict: 'ok', done: false, newWords: [{ word: 'playa', gloss: 'beach' }] };
const turn = (who: 'ai' | 'me', text: string): TalkTurn => ({ who, text, at: 1 });

const task = (o: Partial<TalkTask> = {}): TalkTask => ({
  phase: 'item', kind: 'sure', item: { kind: 'sure', id: '1', text: 'cinco' }, level: 1, step: 2, ...o,
});
const state = (heard: string, o: Partial<TalkTask> = {}, said = 'La palabra es cinco. Repite.'): TalkState =>
  ({ pending: task(o), turns: [turn('ai', said), turn('me', heard)] }) as unknown as TalkState;
const item = (text: string): Partial<TalkTask> => ({ item: { kind: 'due', id: '1', text }, kind: 'due' });

describe('guardRepeat', () => {
  it('an unrelated sentence judged ok: she asks again', () => {
    const r = guardRepeat(state('me gusta la playa'), { ...ok, done: true, memo: 'm' });
    expect(r).toEqual({ say: 'No te entendí bien. Repite: cinco.', verdict: 'unclear', done: false, newWords: [] });
  });

  it.each([
    ['exact repeat', 'cinco', {}],
    ['repeat inside a sentence', 'yo tengo cinco gatos', {}],
    ['one letter misheard', 'sinco', {}],
    ['a digit', '5', {}],
    ['missing accent', 'arbol', item('el árbol')],
    ['two letters misheard in a long word', 'ventama', item('la ventana')],
    ['a function word item', 'con', item('con')],
  ])('%s: untouched', (_name, heard, o) => {
    expect(guardRepeat(state(heard, o, 'Repite.'), ok)).toBe(ok);
  });

  it('a conjugated repeat of her own sentence is untouched', () => {
    expect(guardRepeat(state('tú comes manzanas', item('comer'), 'Yo como manzanas. Repite.'), ok)).toBe(ok);
  });

  it('a shared article or pronoun is no match', () => {
    expect(guardRepeat(state('yo y el', item('el árbol'), 'Yo digo el árbol.'), ok).verdict).toBe('unclear');
  });

  it.each(['fix', 'unclear', 'info'] as const)('verdict %s is untouched', (verdict) => {
    const reply = { ...ok, verdict };
    expect(guardRepeat(state('me gusta la playa'), reply)).toBe(reply);
  });

  it.each([
    ['step 3', { step: 3 }],
    ['grammar', { kind: 'grammar' as const }],
    ['mistake', { kind: 'mistake' as const }],
    ['retry', { kind: 'retry' as const }],
    ['the opening', { phase: 'open' as const }],
  ])('%s is untouched', (_name, o) => {
    expect(guardRepeat(state('me gusta la playa', o), ok)).toBe(ok);
  });

  it('on the last turn only the praise goes', () => {
    const reply = { ...ok, say: 'Bien. Ahora, seis.', done: true };
    expect(guardRepeat(state('me gusta la playa', { lastTurn: true }), reply)).toEqual({ ...reply, verdict: 'unclear', say: 'Ahora, seis.' });
    expect(guardRepeat(state('me gusta la playa', { lastTurn: true }), { ...ok, say: 'Bien.' }).say).toBe('Bien.');
  });
});
