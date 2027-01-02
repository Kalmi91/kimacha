/**
 * @jest-environment node
 */
// The reminder pushes (cloud/push.ts) through cloud/worker.ts's Durable Object, on a real SQLite (the harness of newsWorker.test.ts).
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

// not a plain import: the app's typecheck has no Cloudflare types
const { parseEndpoint, PUSH_DAYS, PUSH_NEW_PER_DAY } = jest.requireActual<{ parseEndpoint(v: unknown): string | null; PUSH_DAYS: number; PUSH_NEW_PER_DAY: number }>('../../../cloud/push');
const DAY = 86_400_000;
const FCM = 'https://fcm.googleapis.com/fcm/send/abc';
const NOW = Date.UTC(2027, 0, 2, 18, 0);

let sqlJs: Promise<any> | null = null;
let clock: number;
const sent = jest.fn();
const realFetch = globalThis.fetch;

beforeEach(() => {
  clock = NOW;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  sent.mockReset().mockResolvedValue({ status: 201, ok: true });
  globalThis.fetch = sent as never;
});
afterEach(() => {
  jest.restoreAllMocks();
  globalThis.fetch = realFetch;
});

async function startCloud() {
  const SQL = await (sqlJs ??= initSqlJs());
  const db = new SQL.Database();
  const sql = {
    exec: (query: string, ...bindings: unknown[]) => {
      const stmt = db.prepare(query);
      try {
        stmt.bind(bindings);
        const rows: Record<string, any>[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        return { toArray: () => rows };
      } finally {
        stmt.free();
      }
    },
  };
  let alarmAt: number | null = null;
  const storage = { sql, setAlarm: async (at: number) => { alarmAt = at; }, deleteAlarm: async () => { alarmAt = null; } };
  const { KimachaUsers } = jest.requireActual<{ KimachaUsers: new (ctx: unknown, env: unknown) => { fetch(req: Request): Promise<Response>; alarm(): Promise<void> } }>('../../../cloud/worker');
  const obj = new KimachaUsers({ storage }, {});
  const call = async (method: string, path: string, body?: unknown, ip = '1.2.3.4') => {
    const res = await obj.fetch(new Request('https://cloud.test' + path, { method, headers: { 'CF-Connecting-IP': ip }, body: body === undefined ? undefined : JSON.stringify(body) }));
    return { status: res.status, body: (await res.json()) as any };
  };
  return { call, ring: () => obj.alarm(), alarmAt: () => alarmAt, rows: () => sql.exec('SELECT * FROM push').toArray() };
}

it('calls only the push services of the browsers', () => {
  for (const ok of [FCM, 'https://web.push.apple.com/Qx', 'https://updates.push.services.mozilla.com/wpush/v2/g', 'https://wns2-par02p.notify.windows.com/w/?token=B']) expect(parseEndpoint(ok)).toBe(ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evilfcm.googleapis.com/x', 'https://push.apple.com.evil.test/', 'https://fcm.googleapis.com:8443/x', 'https://a:b@fcm.googleapis.com/x', 'https://127.0.0.1/', FCM + 'x'.repeat(1000), 5, null]) {
    expect(parseEndpoint(bad)).toBeNull();
  }
});

it('the key is made once', async () => {
  const cloud = await startCloud();
  const [a, b] = await Promise.all([cloud.call('GET', '/api/push/key'), cloud.call('GET', '/api/push/key')]);
  expect(a.body.key).toBe(b.body.key);
  expect(Buffer.from(a.body.key, 'base64url')).toHaveLength(65);
});

it('sends a signed, empty push when it is due, then one a day, and stops after a week', async () => {
  const cloud = await startCloud();
  const at = NOW + DAY;
  expect((await cloud.call('POST', '/api/push', { endpoint: FCM, at })).status).toBe(200);
  expect(cloud.alarmAt()).toBe(at);
  await cloud.ring();
  expect(sent).not.toHaveBeenCalled();
  for (let day = 0; day < PUSH_DAYS; day++) {
    expect(cloud.alarmAt()).toBe(at + day * DAY);
    clock = at + day * DAY + 500;
    await cloud.ring();
    expect(sent).toHaveBeenCalledTimes(day + 1);
  }
  expect(cloud.alarmAt()).toBeNull();
  expect(cloud.rows()).toEqual([]);

  const [url, init] = sent.mock.calls[0];
  expect(url).toBe(FCM);
  expect(init.body).toBeUndefined();
  const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(init.headers.Authorization)!;
  const [head, claims, signature] = token.split('.');
  expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: Math.floor((at + 500) / 1000) + 12 * 3600, sub: 'https://kimacha.com' });
  const ec = { name: 'ECDSA', namedCurve: 'P-256' };
  const publicKey = await crypto.subtle.importKey('raw', Buffer.from(key, 'base64url'), ec, false, ['verify']);
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, Buffer.from(signature, 'base64url'), Buffer.from(`${head}.${claims}`))).toBe(true);
});

it('a visit moves the reminder: that day gets none', async () => {
  const cloud = await startCloud();
  await cloud.call('POST', '/api/push', { endpoint: FCM, at: NOW + DAY });
  clock = NOW + DAY - 3_600_000;
  await cloud.call('POST', '/api/push', { endpoint: FCM, at: clock + DAY });
  clock = NOW + DAY + 1000;
  await cloud.ring();
  expect(sent).not.toHaveBeenCalled();
  expect(cloud.rows()).toHaveLength(1);
});

it('a late alarm sends one reminder, not one for every missed day', async () => {
  const cloud = await startCloud();
  await cloud.call('POST', '/api/push', { endpoint: FCM, at: NOW + DAY });
  clock = NOW + 3.5 * DAY;
  await cloud.ring();
  expect(sent).toHaveBeenCalledTimes(1);
  expect(cloud.alarmAt()).toBe(NOW + 4 * DAY);
});

it('forgets a browser that took the permission back; another failure keeps it', async () => {
  const cloud = await startCloud();
  await cloud.call('POST', '/api/push', { endpoint: FCM, at: NOW + 1000 });
  clock = NOW + 2000;
  sent.mockResolvedValueOnce({ status: 503, ok: false });
  await cloud.ring();
  expect(cloud.rows()).toHaveLength(1);
  clock += DAY;
  sent.mockResolvedValueOnce({ status: 410, ok: false });
  await cloud.ring();
  expect(cloud.rows()).toEqual([]);
  expect(cloud.alarmAt()).toBeNull();
});

it('refuses a bad time or address, and too many new browsers from one address', async () => {
  const cloud = await startCloud();
  for (const body of [{ endpoint: FCM, at: NOW }, { endpoint: FCM, at: NOW + 3 * DAY }, { endpoint: FCM, at: 'x' }, { endpoint: 'https://evil.test/', at: NOW + DAY }, null]) {
    expect((await cloud.call('POST', '/api/push', body)).status).toBe(400);
  }
  for (let i = 0; i < PUSH_NEW_PER_DAY; i++) expect((await cloud.call('POST', '/api/push', { endpoint: FCM + i, at: NOW + DAY })).status).toBe(200);
  expect((await cloud.call('POST', '/api/push', { endpoint: FCM + 'more', at: NOW + DAY })).status).toBe(429);
  expect((await cloud.call('POST', '/api/push', { endpoint: FCM + 0, at: NOW + DAY / 2 })).status).toBe(200); // a known one may always move
  expect((await cloud.call('POST', '/api/push', { endpoint: FCM + 'more', at: NOW + DAY }, '5.6.7.8')).status).toBe(200);
});

it('switching off takes the browser out at once', async () => {
  const cloud = await startCloud();
  await cloud.call('POST', '/api/push', { endpoint: FCM, at: NOW + DAY });
  expect((await cloud.call('DELETE', '/api/push', { endpoint: FCM })).status).toBe(200);
  expect(cloud.rows()).toEqual([]);
  expect(cloud.alarmAt()).toBeNull();
});
