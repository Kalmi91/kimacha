import type { TalkState } from '../session';
import type { TalkTurn } from '../types';

const URL_VAR = 'EXPO_PUBLIC_KIMACHA_TALK_LOG_URL';

function load(url: string | undefined) {
  let mod!: typeof import('../transcript');
  jest.isolateModules(() => {
    if (url === undefined) delete process.env[URL_VAR];
    else process.env[URL_VAR] = url;
    jest.doMock('@/lib/appBuild', () => ({ feedbackBuildTag: () => 'v9.9.9' }));
    mod = require('../transcript');
  });
  return mod;
}

const turns: TalkTurn[] = [
  { who: 'ai', text: 'Hola', at: 1000, verdict: 'info' },
  { who: 'me', text: 'Hola María', at: 2000, typed: true },
  { who: 'ai', text: 'Qué tal', at: 3000 },
];
const state = { startedAt: 555, model: 'claude-haiku-5-5', focus: 'mixed', turns } as unknown as TalkState;
const end = { minutes: 4, summary: 'ok', errors: [], words: ['casa'] };

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  (global as { fetch: unknown }).fetch = fetchMock;
});
afterEach(() => {
  delete process.env[URL_VAR];
});
const okRes = (body: unknown, ok = true) => ({ ok, json: async () => body });

describe('talk transcript upload', () => {
  it('unsentTurns keeps only turns after the cursor, oldest first, three fields', () => {
    const { unsentTurns } = load('x');
    expect(unsentTurns(turns, 1000)).toEqual([
      { who: 'me', text: 'Hola María', at: 2000 },
      { who: 'ai', text: 'Qué tal', at: 3000 },
    ]);
    expect(unsentTurns(turns, 3000)).toEqual([]);
  });

  it('is a no-op without the URL', async () => {
    const m = load(undefined);
    expect(m.talkLogOn()).toBe(false);
    expect(await m.sendTranscriptPart(state, 1, 0, end)).toEqual({ ok: false, sentAt: 0, posted: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts the contract payload without end', async () => {
    const m = load('https://example.test/exec');
    fetchMock.mockResolvedValue(okRes({ ok: true }));
    const r = await m.sendTranscriptPart(state, 1, 1000);
    expect(r).toEqual({ ok: true, sentAt: 3000, posted: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.test/exec');
    expect(init.headers['Content-Type']).toBe('text/plain;charset=utf-8');
    expect(JSON.parse(init.body)).toEqual({
      v: 1, talkId: '555', part: 1, app: 'v9.9.9', model: 'claude-haiku-5-5', focus: 'mixed',
      turns: [{ who: 'me', text: 'Hola María', at: 2000 }, { who: 'ai', text: 'Qué tal', at: 3000 }],
    });
  });

  it('puts end only in the final send, and sends it even without new turns', async () => {
    const m = load('https://example.test/exec');
    fetchMock.mockResolvedValue(okRes({ ok: true }));
    await m.sendTranscriptPart(state, 2, 3000, end);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.part).toBe(2);
    expect(body.turns).toEqual([]);
    expect(body.end).toEqual(end);
  });

  it('skips the post when nothing is unsent and there is no end', async () => {
    const m = load('https://example.test/exec');
    expect(await m.sendTranscriptPart(state, 3, 3000)).toEqual({ ok: true, sentAt: 3000, posted: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the old cursor on network error, non-2xx and ok:false', async () => {
    const m = load('https://example.test/exec');
    fetchMock.mockRejectedValueOnce(new Error('net'));
    expect((await m.sendTranscriptPart(state, 1, 500)).sentAt).toBe(500);
    fetchMock.mockResolvedValueOnce(okRes({ ok: true }, false));
    expect((await m.sendTranscriptPart(state, 1, 500)).ok).toBe(false);
    fetchMock.mockResolvedValueOnce(okRes({ ok: false, error: 'x' }));
    const r = await m.sendTranscriptPart(state, 1, 500);
    expect(r).toEqual({ ok: false, sentAt: 500, posted: false });
  });
});
