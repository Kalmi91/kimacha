// The crash report routes of cloud/worker.ts's Durable Object, run for real under jest on a real SQLite (the harness of
// newsWorker.test.ts).
import {
  CRASH_MAX_BODY_BYTES, CRASH_MAX_NEW_PER_DAY, CRASH_MAX_NOTICES_PER_DAY, CRASH_MAX_REPORTS_PER_DAY, CRASH_MAX_ROWS,
  CRASH_MESSAGE_MAX, CRASH_RETENTION_DAYS, CRASH_STACK_MAX,
} from '../../../cloud/crash';

jest.mock(
  'cloudflare:workers',
  () => ({
    DurableObject: class {
      ctx: unknown;
      env: unknown;
      constructor(ctx: unknown, env: unknown) {
        this.ctx = ctx;
        this.env = env;
      }
    },
  }),
  { virtual: true },
);

const initSqlJs = require('sql.js/dist/sql-asm.js');

const KEY = 'k'.repeat(32);
const NOTIFY = 'https://sheet.test/hook';
const NOW = Date.UTC(2026, 11, 21, 12);
const DAY_MS = 86_400_000;
const CRASH = { event: 'render-error', platform: 'web', version: 'v4.2.36 (161)', message: 'Cannot read x', stack: 'at Screen\nat Root' };

let sqlJs: Promise<any> | null = null;
const fetchMock = jest.fn();
// the sheet script's answer
const answer = (body: unknown = { ok: true }, ok = true) => ({ ok, json: async () => body });
const realFetch = global.fetch;

beforeEach(() => {
  // only the clock is faked: Date.now() and new Date()
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  fetchMock.mockReset().mockResolvedValue(answer());
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

async function startCloud(notifyUrl: string | undefined = NOTIFY) {
  const SQL = await (sqlJs ??= initSqlJs());
  const db = new SQL.Database();
  const sql = {
    exec: jest.fn((query: string, ...bindings: unknown[]) => {
      const stmt = db.prepare(query);
      try {
        stmt.bind(bindings);
        const rows: Record<string, any>[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        return { toArray: () => rows };
      } finally {
        stmt.free();
      }
    }),
  };
  const waiting: Promise<unknown>[] = [];
  const { KimachaUsers } = jest.requireActual<{ KimachaUsers: new (ctx: unknown, env: unknown) => { fetch(req: Request): Promise<Response> } }>('../../../cloud/worker');
  const create = () => new KimachaUsers(
    { storage: { sql }, waitUntil: (p: Promise<unknown>) => waiting.push(p) },
    { ADMIN_KEY: KEY, CRASH_NOTIFY_URL: notifyUrl },
  );
  let obj = create();
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await obj.fetch(
      new Request('https://cloud.test' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    );
    return { status: res.status, body: (await res.json()) as any };
  };
  const settle = () => Promise.all(waiting.splice(0));
  return {
    call,
    settle,
    // a new Durable Object on the same storage, as after an eviction
    restart: () => { obj = create(); },
    exec: sql.exec,
    send: async (over: Record<string, unknown> = {}, headers?: Record<string, string>) => {
      const res = await call('POST', '/api/crash', { ...CRASH, ...over }, headers);
      await settle();
      return res;
    },
    admin: (key = KEY) => call('GET', '/api/admin/crashes', undefined, { Authorization: 'Bearer ' + key }),
    rows: (where = '') => sql.exec('SELECT * FROM crashes ' + where).toArray(),
    seed: (sig: string, day: string, count = 1, dayCount = 1) =>
      sql.exec(
        "INSERT INTO crashes (sig, version, platform, event, message, stack, count, day_count, first_day, last_day) VALUES (?, 'v1', 'web', 'js-error', ?, '', ?, ?, ?, ?)",
        sig, sig, count, dayCount, day, day,
      ),
  };
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
// distinct messages that stay distinct after the numbers are removed
const name = (i: number) => 'Failure ' + 'a'.repeat(i + 1);

describe('crash reports', () => {
  it('stores a report; the same error again raises the count, another version or first code line is another row', async () => {
    const cloud = await startCloud();
    expect(await cloud.send()).toEqual({ status: 200, body: {} });
    await cloud.send({ stack: 'at Screen\nat Other' });
    expect(cloud.rows()).toEqual([expect.objectContaining({ ...CRASH, count: 2, day_count: 2, first_day: '2026-12-21', last_day: '2026-12-21' })]);
    await cloud.send({ version: 'v4.2.37 (162)' });
    await cloud.send({ stack: 'at Elsewhere\nat Root' });
    expect(cloud.rows()).toHaveLength(3);
  });

  it('ignores the numbers of a message, but keeps the exit reasons apart', async () => {
    const cloud = await startCloud();
    const exit = (message: string) => cloud.send({ event: 'process-exit', platform: 'android', message, stack: '' });
    await exit('reason=4 (crash); pssKb=128');
    await exit('reason=4 (crash); pssKb=999');
    expect(cloud.rows()).toHaveLength(1);
    await exit('reason=6 (anr); pssKb=128');
    expect(cloud.rows()).toHaveLength(2);
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['an array', [CRASH]],
    ['an unknown event', { ...CRASH, event: 'other' }],
    ['an unknown platform', { ...CRASH, platform: 'ios' }],
    ['a message that is not text', { ...CRASH, message: 5 }],
  ])('answers 400 and stores nothing for %s', async (_name, body) => {
    const cloud = await startCloud();
    expect(await cloud.call('POST', '/api/crash', body)).toEqual({ status: 400, body: { error: 'bad_input' } });
    expect(cloud.rows()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stores an odd version as v?', async () => {
    const cloud = await startCloud();
    await cloud.send({ version: '<script>' });
    expect(cloud.rows()[0].version).toBe('v?');
  });

  it('cuts the message and the stack to their limits', async () => {
    const cloud = await startCloud();
    await cloud.send({ message: 'm'.repeat(CRASH_MESSAGE_MAX + 10), stack: 's'.repeat(CRASH_STACK_MAX + 10) });
    expect(cloud.rows()[0].message).toHaveLength(CRASH_MESSAGE_MAX);
    expect(cloud.rows()[0].stack).toHaveLength(CRASH_STACK_MAX);
  });

  it.each(['render-error', 'js-fatal', 'process-exit'])('announces a %s once', async (event) => {
    const cloud = await startCloud();
    await cloud.send({ event });
    await cloud.send({ event });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(NOTIFY);
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(cloud.rows()[0].notified_day).toBe('2026-12-21');
  });

  it.each(['js-error', 'unhandled-rejection'])('only lists a %s', async (event) => {
    const cloud = await startCloud();
    await cloud.send({ event });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cloud.rows()).toHaveLength(1);
  });

  it('sends no notice without CRASH_NOTIFY_URL', async () => {
    const cloud = await startCloud('');
    await cloud.send();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cloud.rows()[0].notified_day).toBeNull();
  });

  it.each<[string, () => void]>([
    ['rejects', () => fetchMock.mockRejectedValueOnce(new Error('down'))],
    ['answers not ok', () => fetchMock.mockResolvedValueOnce(answer({}, false))],
    ['answers 200 with ok: false', () => fetchMock.mockResolvedValueOnce(answer({ ok: false }))],
  ])('tries a notice again on the next report when the request %s', async (_name, fail) => {
    const cloud = await startCloud();
    fail();
    await cloud.send();
    expect(cloud.rows()[0].notified_day).toBeNull();
    await cloud.send();
    await cloud.send();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cloud.rows()[0].notified_day).toBe('2026-12-21');
  });

  it('gives one notice for two reports of the same crash at once', async () => {
    const cloud = await startCloud();
    await Promise.all([cloud.call('POST', '/api/crash', CRASH), cloud.call('POST', '/api/crash', CRASH)]);
    await cloud.settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cloud.rows()[0].count).toBe(2);
  });

  it('holds back the notices over the day limit until the crash comes again the next day', async () => {
    const cloud = await startCloud();
    for (let i = 0; i <= CRASH_MAX_NOTICES_PER_DAY; i++) await cloud.send({ message: name(i) });
    expect(fetchMock).toHaveBeenCalledTimes(CRASH_MAX_NOTICES_PER_DAY);
    jest.setSystemTime(NOW + DAY_MS);
    await cloud.send({ message: name(CRASH_MAX_NOTICES_PER_DAY) });
    expect(fetchMock).toHaveBeenCalledTimes(CRASH_MAX_NOTICES_PER_DAY + 1);
    expect(JSON.parse(fetchMock.mock.calls[CRASH_MAX_NOTICES_PER_DAY][1].body).timestamp).toBe(new Date(NOW + DAY_MS).toISOString());
  });

  it('writes the notice in the fields of the feedback sheet', async () => {
    const cloud = await startCloud();
    await cloud.send();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.feedbackText.startsWith('[crash] ')).toBe(true);
    expect(body.currentCard).toContain(CRASH.version);
  });

  it('drops a new error over CRASH_MAX_NEW_PER_DAY, and still counts a known one', async () => {
    const cloud = await startCloud('');
    for (let i = 0; i < CRASH_MAX_NEW_PER_DAY; i++) await cloud.send({ message: name(i) });
    expect(await cloud.send({ message: name(CRASH_MAX_NEW_PER_DAY) })).toEqual({ status: 200, body: {} });
    expect(cloud.rows()).toHaveLength(CRASH_MAX_NEW_PER_DAY);
    await cloud.send({ message: name(0) });
    expect(cloud.rows('WHERE count = 2')).toHaveLength(1);
  });

  it('makes room at CRASH_MAX_ROWS by dropping the row seen the longest ago', async () => {
    const cloud = await startCloud('');
    cloud.seed('oldest', dayOf(NOW - 10 * DAY_MS), 100);
    for (let i = 1; i < CRASH_MAX_ROWS; i++) cloud.seed('s' + i, dayOf(NOW - DAY_MS));
    await cloud.send();
    expect(cloud.rows()).toHaveLength(CRASH_MAX_ROWS);
    expect(cloud.rows("WHERE sig = 'oldest'")).toEqual([]);
    expect(cloud.rows(`WHERE message = '${CRASH.message}'`)).toHaveLength(1);
  });

  it('takes no more than CRASH_MAX_REPORTS_PER_DAY reports', async () => {
    const cloud = await startCloud();
    cloud.seed('busy', dayOf(NOW), CRASH_MAX_REPORTS_PER_DAY, CRASH_MAX_REPORTS_PER_DAY);
    expect(await cloud.send()).toEqual({ status: 200, body: {} });
    expect(cloud.rows()).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
    jest.setSystemTime(NOW + DAY_MS);
    await cloud.send();
    expect(cloud.rows()).toHaveLength(2);
  });

  it('deletes rows older than CRASH_RETENTION_DAYS on the next report', async () => {
    const cloud = await startCloud();
    cloud.seed('expired', dayOf(NOW - (CRASH_RETENTION_DAYS + 1) * DAY_MS));
    cloud.seed('kept', dayOf(NOW - CRASH_RETENTION_DAYS * DAY_MS));
    await cloud.send();
    expect(cloud.rows("WHERE sig IN ('expired', 'kept')").map((r) => r.sig)).toEqual(['kept']);
  });

  it('lists the crashes for the admin only, newest day first', async () => {
    const cloud = await startCloud();
    expect((await cloud.call('GET', '/api/admin/crashes')).status).toBe(401);
    expect((await cloud.admin('x'.repeat(32))).status).toBe(401);
    await cloud.send({ message: 'Older' });
    jest.setSystemTime(NOW + DAY_MS);
    await cloud.send({ message: 'Newer', event: 'js-error' });
    const { status, body } = await cloud.admin();
    expect(status).toBe(200);
    expect(body.notify).toBe(true);
    expect(body.items).toEqual([
      { version: CRASH.version, platform: 'web', event: 'js-error', message: 'Newer', stack: CRASH.stack, count: 1, firstDay: '2026-12-22', lastDay: '2026-12-22', notifiedDay: null },
      expect.objectContaining({ message: 'Older', notifiedDay: '2026-12-21' }),
    ]);
  });

  it('says that no notice address is set', async () => {
    const cloud = await startCloud('');
    expect((await cloud.admin()).body).toEqual({ items: [], notify: false });
  });

  it('answers 405 for a wrong method', async () => {
    const cloud = await startCloud();
    expect((await cloud.call('GET', '/api/crash')).status).toBe(405);
    expect((await cloud.call('POST', '/api/admin/crashes', {})).status).toBe(405);
  });

  it('stores nothing about the caller', async () => {
    const cloud = await startCloud();
    await cloud.send({}, { 'CF-Connecting-IP': '203.0.113.77', 'User-Agent': 'SecretBrowser/9' });
    const stored = JSON.stringify(cloud.rows()) + fetchMock.mock.calls[0][1].body;
    expect(cloud.rows()).toHaveLength(1);
    expect(stored).not.toContain('203.0.113.77');
    expect(stored).not.toContain('SecretBrowser');
  });
});

describe('crash reports: limits of one day and one request', () => {
  it('runs no sql statement for a report over the day limit', async () => {
    const cloud = await startCloud();
    for (let i = 0; i < CRASH_MAX_REPORTS_PER_DAY; i++) await cloud.send({ event: 'js-error' });
    cloud.exec.mockClear();
    expect(await cloud.send()).toEqual({ status: 200, body: {} });
    expect(cloud.exec).not.toHaveBeenCalled();
    expect(cloud.rows()).toEqual([expect.objectContaining({ count: CRASH_MAX_REPORTS_PER_DAY })]);
  });

  it('takes the count of the day over from the table in a new object', async () => {
    const cloud = await startCloud();
    cloud.seed('busy', dayOf(NOW), 900, CRASH_MAX_REPORTS_PER_DAY - 1);
    cloud.restart();
    await cloud.send();
    await cloud.send();
    expect(cloud.rows(`WHERE message = '${CRASH.message}'`)).toEqual([expect.objectContaining({ count: 1 })]);
    cloud.restart();
    await cloud.send();
    expect(cloud.rows(`WHERE message = '${CRASH.message}'`)[0].count).toBe(1);
  });

  it('counts from zero the next day and deletes the expired rows then', async () => {
    const cloud = await startCloud();
    cloud.seed('expiring', dayOf(NOW - CRASH_RETENTION_DAYS * DAY_MS));
    cloud.seed('busy', dayOf(NOW), 900, CRASH_MAX_REPORTS_PER_DAY);
    await cloud.send();
    expect(cloud.rows()).toHaveLength(2);
    jest.setSystemTime(NOW + DAY_MS);
    await cloud.send();
    expect(cloud.rows("WHERE sig = 'expiring'")).toEqual([]);
    expect(cloud.rows(`WHERE message = '${CRASH.message}'`)).toHaveLength(1);
  });

  it('answers 413 and stores nothing for a body announced as too large', async () => {
    const cloud = await startCloud();
    expect(await cloud.send({}, { 'Content-Length': String(CRASH_MAX_BODY_BYTES + 1) })).toEqual({ status: 413, body: { error: 'too_large' } });
    expect(cloud.rows()).toEqual([]);
    expect((await cloud.send({}, { 'Content-Length': String(CRASH_MAX_BODY_BYTES) })).status).toBe(200);
  });

  it('counts a 200 answer that is not JSON as sent', async () => {
    const cloud = await startCloud();
    fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.reject(new SyntaxError('not JSON')) });
    await cloud.send();
    await cloud.send();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cloud.rows()[0].notified_day).toBe('2026-12-21');
  });
});
