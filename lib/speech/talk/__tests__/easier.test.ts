import type { TalkRequest, TalkResult } from '../client';
import { hardness, makeEasier, type HardCtx } from '../easier';
import type { TalkReply } from '../types';

const ctx = (o: Partial<HardCtx> = {}): HardCtx => ({ level: 1, ...o });
const words = (n: number) => `${Array.from({ length: n }, () => 'casa').join(' ')}.`;
const HARD = 'La casa es grande. La casa es grande. Tengo una casa.';
const EASY = 'Tengo una casa.';

const reply = (say: string, o: Partial<TalkReply> = {}): TalkReply => ({ say, verdict: 'ok', done: false, newWords: [], ...o });
const req: TalkRequest = { model: 'fast', system: [], messages: [{ role: 'user', content: 'TAREA' }] };
const answer = (r: TalkReply): TalkResult => ({ ok: true, reply: r, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } });
const signal = () => new AbortController().signal;

describe('hardness', () => {
  it('an easy line', () => {
    expect(hardness('Bien. ¿La casa es grande?', ctx())).toEqual({ hard: false, reasons: [], score: 0 });
  });
  it('more than 2 sentences', () => {
    const h = hardness(HARD, ctx());
    expect(h.hard).toBe(true);
    expect(h.reasons).toHaveLength(1);
    expect(h.score).toBe(1);
  });
  it.each([[1, 10], [2, 14], [3, 18]] as const)('level %i takes %i words, not one more', (level, limit) => {
    expect(hardness(words(limit), ctx({ level })).hard).toBe(false);
    const h = hardness(words(limit + 1), ctx({ level }));
    expect(h.hard).toBe(true);
    expect(h.score).toBe(1);
  });
  it('a sentence is counted by its words, not by its signs', () => {
    expect(hardness('¿ casa casa casa casa casa casa casa casa casa casa ?', ctx()).hard).toBe(false);
  });
});

describe('makeEasier', () => {
  it('no call when easy', async () => {
    const send = jest.fn();
    const first = reply(EASY);
    expect(await makeEasier(req, first, ctx(), send, signal())).toBe(first);
    expect(send).not.toHaveBeenCalled();
  });

  it('one call when hard: only say comes from the second answer, the first request is not changed', async () => {
    const first = reply(HARD, { done: true, memo: 'm', newWords: [{ word: 'casa', gloss: 'house' }] });
    const send = jest.fn(async (_r: TalkRequest, _o?: { signal?: AbortSignal }) => answer(reply(EASY, { verdict: 'fix' })));
    expect(await makeEasier(req, first, ctx(), send, signal())).toEqual({ ...first, say: EASY });
    expect(send).toHaveBeenCalledTimes(1);
    const sent = send.mock.calls[0][0];
    expect(sent.model).toBe(req.model);
    expect(sent.system).toBe(req.system);
    expect(sent.messages[0].content).toContain('TAREA');
    expect(sent.messages[0].content).toContain(HARD);
    expect(sent.messages[0].content).toContain('at most 10 words');
    expect(req.messages[0].content).toBe('TAREA');
  });

  it.each([
    ['a failed answer', async () => ({ ok: false, kind: 'offline' }) as TalkResult],
    ['a throwing call', async () => { throw new Error('x'); }],
    ['an answer that is not easier', async () => answer(reply(HARD))],
  ])('%s keeps the first reply', async (_name, send) => {
    const first = reply(HARD);
    expect(await makeEasier(req, first, ctx(), send, signal())).toBe(first);
  });

  it('after 6 seconds the first reply stays and the call is aborted', async () => {
    jest.useFakeTimers();
    let inner: AbortSignal | undefined;
    const first = reply(HARD);
    const p = makeEasier(req, first, ctx(), (_r, o) => { inner = o?.signal; return new Promise<TalkResult>(() => {}); }, signal());
    await jest.advanceTimersByTimeAsync(5999);
    expect(inner?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(await p).toBe(first);
    expect(inner?.aborted).toBe(true);
    jest.useRealTimers();
  });

  it('leaving aborts the second call', async () => {
    const outer = new AbortController();
    let inner: AbortSignal | undefined;
    const first = reply(HARD);
    const p = makeEasier(req, first, ctx(), (_r, o) => { inner = o?.signal; return new Promise<TalkResult>(() => {}); }, outer.signal);
    outer.abort();
    expect(await p).toBe(first);
    expect(inner?.aborted).toBe(true);
  });
});
