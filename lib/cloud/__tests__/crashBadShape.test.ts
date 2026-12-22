/**
 * @jest-environment node
 */
// POST /api/crash with a body of the wrong shape: 400 bad_input, never a 500, nothing stored. Harness of crashWorker.test.ts.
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

it.each<[string, string]>([
  ['null', 'null'],
  ['an array', '[]'],
  ['a number', '5'],
  ['half a JSON', '{'],
  ['nothing', ''],
  ['a message that is a number', JSON.stringify({ ...CRASH, message: 5 })],
  ['no stack', JSON.stringify({ ...CRASH, stack: undefined })],
  ['an unknown event', JSON.stringify({ ...CRASH, event: 'x' })],
  ['an unknown platform', JSON.stringify({ ...CRASH, platform: 'ios' })],
])('refuses %s', async (_name, raw) => {
  const cloud = await startCloud();
  const { KimachaUsers } = jest.requireActual<{ KimachaUsers: new (ctx: unknown, env: unknown) => { fetch(req: Request): Promise<Response> } }>('../../../cloud/worker');
  const db = { exec: cloud.exec };
  const obj = new KimachaUsers({ storage: { sql: db }, waitUntil: () => {} }, { ADMIN_KEY: KEY });
  const res = await obj.fetch(new Request('https://cloud.test/api/crash', { method: 'POST', body: raw }));
  expect([res.status, await res.json()]).toEqual([400, { error: 'bad_input' }]);
  expect(cloud.rows()).toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});
