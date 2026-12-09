import { sendTalk } from '../client';
import { buildSystem } from '../prompt';
import type { TalkMaterial } from '../types';

const KEY = 'sk-ant-' + 'k'.repeat(30);
const material: TalkMaterial = { sure: [], due: [], hard: [], mistakes: [], grammar: [], tenses: [], level: 'A1' };
const req = { model: 'fast' as const, system: buildSystem(material, null, 'en'), messages: [{ role: 'user' as const, content: 'hola' }] };
const goodText = JSON.stringify({ say: 'Bien.', verdict: 'ok', done: false, newWords: [], err: null, memo: null });
const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 3, cache_creation_input_tokens: 2 };
const okBody = (text = goodText, extra: object = {}) => ({ content: [{ type: 'text', text }], stop_reason: 'end_turn', usage, ...extra });
const resp = (status: number, body: unknown = {}) => ({ status, json: async () => body }) as unknown as Response;
const fx = (...rs: (Response | Error)[]) => {
  const m = jest.fn(async () => {
    const r = rs.shift() as Response | Error;
    if (r instanceof Error) throw r;
    return r;
  });
  return m;
};
const send = (m: jest.Mock, extra: { signal?: AbortSignal } = {}) => sendTalk(req, { fetchImpl: m as unknown as typeof fetch, ...extra });

beforeEach(() => {
  process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY = KEY;
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('sendTalk (R17, R18)', () => {
  it('returns the reply and usage on a good 200', async () => {
    const r = await send(fx(resp(200, okBody())));
    expect(r).toEqual({ ok: true, reply: { say: 'Bien.', verdict: 'ok', done: false, newWords: [] }, usage: { input: 10, output: 5, cacheRead: 3, cacheWrite: 2 } });
  });
  it('maps the status codes', async () => {
    expect(await send(fx(resp(401)))).toEqual({ ok: false, kind: 'auth' });
    expect(await send(fx(resp(403)))).toEqual({ ok: false, kind: 'auth' });
    expect(await send(fx(resp(429)))).toEqual({ ok: false, kind: 'limit' });
    expect(await send(fx(resp(400, { error: { message: 'Your Credit balance is too low' } })))).toEqual({ ok: false, kind: 'limit' });
    expect(await send(fx(resp(400, { error: { message: 'bad field' } })))).toEqual({ ok: false, kind: 'bad' });
    expect(await send(fx({ status: 400, json: async () => { throw new Error('x'); } } as unknown as Response))).toEqual({ ok: false, kind: 'bad' });
    expect(await send(fx(resp(400, { error: {} })))).toEqual({ ok: false, kind: 'bad' });
    expect(await send(fx(resp(529)))).toEqual({ ok: false, kind: 'busy' });
    expect(await send(fx(resp(503)))).toEqual({ ok: false, kind: 'busy' });
    expect(await send(fx(resp(418)))).toEqual({ ok: false, kind: 'bad' });
  });
  it('maps a fetch exception to offline', async () => {
    expect(await send(fx(new Error('network')))).toEqual({ ok: false, kind: 'offline' });
  });
  it('times out after 20 seconds', async () => {
    jest.useFakeTimers();
    const never = jest.fn((_u: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new Error('aborted')));
    }));
    const p = send(never as unknown as jest.Mock);
    await jest.advanceTimersByTimeAsync(20000);
    expect(await p).toEqual({ ok: false, kind: 'timeout' });
  });
  it('maps an outer abort to aborted', async () => {
    const ctrl = new AbortController();
    const hang = jest.fn((_u: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new Error('aborted')));
    }));
    const p = send(hang as unknown as jest.Mock, { signal: ctrl.signal });
    ctrl.abort();
    expect(await p).toEqual({ ok: false, kind: 'aborted' });
    const pre = new AbortController();
    pre.abort();
    const m = fx();
    expect(await send(m, { signal: pre.signal })).toEqual({ ok: false, kind: 'aborted' });
    expect(m).not.toHaveBeenCalled();
  });
  it('retries once on a bad shape and sums the usage', async () => {
    const m = fx(resp(200, okBody('nope')), resp(200, okBody()));
    const r = await send(m);
    expect(m).toHaveBeenCalledTimes(2);
    expect(r.ok && r.usage).toEqual({ input: 20, output: 10, cacheRead: 6, cacheWrite: 4 });
  });
  it('gives bad after two bad answers, also refusal, max_tokens, odd bodies', async () => {
    const m = fx(resp(200, okBody('nope')), resp(200, okBody('nope')));
    expect(await send(m)).toEqual({ ok: false, kind: 'bad' });
    expect(m).toHaveBeenCalledTimes(2);
    expect(await send(fx(resp(200, okBody(goodText, { stop_reason: 'refusal' })), resp(200, okBody(goodText, { stop_reason: 'max_tokens' }))))).toEqual({ ok: false, kind: 'bad' });
    expect(await send(fx(resp(200, { content: 'x' }), resp(200, { content: [{ type: 'tool_use' }] })))).toEqual({ ok: false, kind: 'bad' });
    const broken = { status: 200, json: async () => { throw new Error('x'); } } as unknown as Response;
    expect(await send(fx(broken, broken))).toEqual({ ok: false, kind: 'bad' });
  });
  it('treats a non-numeric usage as zero', async () => {
    const r = await send(fx(resp(200, { content: [{ type: 'text', text: goodText }], usage: { input_tokens: 'x' } })));
    expect(r.ok && r.usage).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
    const r2 = await send(fx(resp(200, { content: [{ type: 'text', text: goodText }] })));
    expect(r2.ok && r2.usage.input).toBe(0);
  });
  it('gives auth without a key and never calls fetch', async () => {
    delete process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
    const m = fx();
    expect(await send(m)).toEqual({ ok: false, kind: 'auth' });
    expect(m).not.toHaveBeenCalled();
  });
  it('sends the documented headers and body', async () => {
    const m = fx(resp(200, okBody()), resp(200, okBody()));
    await send(m);
    await sendTalk({ ...req, model: 'strong' }, { fetchImpl: m as unknown as typeof fetch });
    const [url, init] = m.mock.calls[0] as unknown as [string, RequestInit];
    const [, init2] = m.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers).toEqual({ 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2026-10-21' });
    const b = JSON.parse(init.body as string);
    expect(b.model).toBe('claude-haiku-5-5');
    expect(b.max_tokens).toBe(300);
    expect(b.thinking).toEqual({ type: 'disabled' });
    expect(b.output_config.effort).toBe('low');
    expect(b.output_config.format.type).toBe('json_schema');
    expect(b.system).toHaveLength(2);
    expect(b).not.toHaveProperty('temperature');
    const b2 = JSON.parse(init2.body as string);
    expect(b2.model).toBe('claude-sonnet-5-5');
    expect(b2.thinking).toEqual({ type: 'between_tools' });
  });
  it('never leaks the key into results or the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => jest.spyOn(console, k).mockImplementation(() => {}));
    const results = [
      await send(fx(resp(200, okBody()))),
      await send(fx(resp(401))),
      await send(fx(new Error('network'))),
      await send(fx(resp(200, okBody('x')), resp(200, okBody('x')))),
    ];
    for (const r of results) expect(JSON.stringify(r)).not.toContain(KEY);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
