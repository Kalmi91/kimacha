// What keeps a stranger out of an account and keeps one sender from hurting everybody else: the new-PIN rule, the PIN change, the
// names on the board, the size of a request and the number of new accounts per address. cloud/worker.ts's Durable Object on a real
// SQLite (sql.js), the same stand-ins as boardWorker.test.ts.
import { NEW_ACCOUNTS_PER_DAY, PROGRESS_BODY_MAX_BYTES, SMALL_BODY_MAX_BYTES } from '../../../cloud/logic';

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

type Row = Record<string, any>;
type Options = { token?: string; ip?: string; body?: unknown; raw?: BodyInit };

let clock = Date.UTC(2026, 10, 3, 12);
beforeEach(() => {
  clock = Date.UTC(2026, 10, 3, 12);
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});
afterEach(() => jest.restoreAllMocks());

async function startCloud(guess: (report: unknown) => Promise<unknown> = async () => true) {
  const db = new (await initSqlJs()).Database();
  const exec = (query: string, ...bindings: unknown[]) => {
    const stmt = db.prepare(query);
    try {
      stmt.bind(bindings);
      const rows: Row[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return { toArray: () => rows };
    } finally {
      stmt.free();
    }
  };
  const { KimachaUsers } = jest.requireActual('../../../cloud/worker');
  const obj = new KimachaUsers({ storage: { sql: { exec } }, waitUntil: () => undefined }, { GUARD: { guess } });
  const call = async (method: string, path: string, o: Options = {}): Promise<{ status: number; body: any }> => {
    const headers: Record<string, string> = { 'CF-Connecting-IP': o.ip ?? '10.0.0.1' };
    if (o.token) headers.Authorization = 'Bearer ' + o.token;
    const init: RequestInit = { method, headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)) };
    const res: Response = await obj.fetch(new Request('https://cloud.test' + path, { ...init, duplex: 'half' } as RequestInit));
    return { status: res.status, body: await res.json() };
  };
  return {
    call,
    rows: (query: string, ...b: unknown[]) => exec(query, ...b).toArray(),
    run: (query: string, ...b: unknown[]) => void exec(query, ...b),
    login: (name: string, pin: string, o: Options = {}) => call('POST', '/api/login', { ...o, body: { name, pin } }),
    changePin: (token: string | undefined, pin: string, newPin: string, ip?: string) => call('POST', '/api/pin', { token, ip, body: { pin, newPin } }),
  };
}

// An account from the hours when a new PIN had 6 to 8 digits: the PIN hash is swapped for the one of `pin`.
async function longPinAccount(cloud: Awaited<ReturnType<typeof startCloud>>, pin = '123456') {
  const { createHash } = require('crypto');
  const token = (await cloud.login('Ana', '1234')).body.token as string;
  const { salt } = cloud.rows('SELECT salt FROM users')[0];
  cloud.run('UPDATE users SET pin_hash = ?', createHash('sha256').update(salt + pin).digest('hex'));
  return token;
}

describe('a new account has a 4-digit PIN', () => {
  it('is made with 4 digits', async () => {
    const cloud = await startCloud();
    expect((await cloud.login('Ana', '1234')).body.created).toBe(true);
    expect((await cloud.login('Ana', '1234')).body.created).toBe(false);
  });

  it('answers no_account for an unknown name with a 6-digit PIN, and creates nothing', async () => {
    const cloud = await startCloud();
    expect(await cloud.login('Ana', '123456')).toEqual({ status: 404, body: { error: 'no_account' } });
    expect(cloud.rows('SELECT * FROM users')).toEqual([]);
  });

  it.each(['123456', '1234567', '12345678'])('still lets an account in with its longer PIN %s', async (pin) => {
    const cloud = await startCloud();
    await longPinAccount(cloud, pin);
    expect((await cloud.login('Ana', pin)).status).toBe(200);
    expect((await cloud.login('Ana', '1234')).body).toEqual({ error: 'bad_pin' });
  });
});

describe('POST /api/pin', () => {
  it('changes the PIN, keeps this device signed in and signs out the others of this account only', async () => {
    const cloud = await startCloud();
    const mine = await longPinAccount(cloud);
    const other = (await cloud.login('Ana', '123456')).body.token as string;
    const bela = (await cloud.login('Bela', '1234')).body.token as string;
    expect(await cloud.changePin(mine, '123456', '4321')).toEqual({ status: 200, body: {} });
    expect((await cloud.call('GET', '/api/progress', { token: mine })).status).toBe(200);
    expect((await cloud.call('GET', '/api/progress', { token: other })).status).toBe(401);
    expect((await cloud.call('GET', '/api/progress', { token: bela })).status).toBe(200);
    expect((await cloud.login('Ana', '123456')).body).toEqual({ error: 'bad_pin' });
    expect((await cloud.login('Ana', '4321')).status).toBe(200);
  });

  it('refuses a missing token, a new PIN of 3 or 6 digits and a wrong current PIN', async () => {
    const cloud = await startCloud();
    const token = (await cloud.login('Ana', '1234')).body.token as string;
    expect((await cloud.changePin(undefined, '1234', '4321')).body).toEqual({ error: 'bad_token' });
    for (const bad of ['654', '654321']) expect((await cloud.changePin(token, '1234', bad)).body).toEqual({ error: 'bad_input' });
    expect((await cloud.changePin(token, '0000', '4321')).body).toEqual({ error: 'bad_pin' });
    expect((await cloud.login('Ana', '1234')).status).toBe(200);
  });

  it('locks a signed-in device that guesses the current PIN', async () => {
    const cloud = await startCloud();
    const token = (await cloud.login('Ana', '1234')).body.token as string;
    for (let i = 0; i < 10; i++) expect((await cloud.changePin(token, '0000', '4321')).status).toBe(401);
    expect((await cloud.changePin(token, '1234', '4321')).status).toBe(429);
  });
});

describe('the board never shows an account name', () => {
  it('shows the forum nick, else a number', async () => {
    const cloud = await startCloud();
    const ana = (await cloud.login('Ana', '1234')).body.token as string;
    const bela = (await cloud.login('Bela', '1234')).body.token as string;
    await cloud.call('POST', '/api/forum/nick', { token: bela, body: { nick: 'Macska' } });
    for (const token of [ana, bela]) await cloud.call('PUT', '/api/board/xp', { token, body: { days: [['2026-11-03', 100]] } });
    const { body } = await cloud.call('GET', '/api/board', { token: ana });
    expect(body.rows.map((r: Row) => r.name).sort()).toEqual(['Macska', 'Player 1']);
    expect(JSON.stringify(body)).not.toMatch(/ana|bela/i);
  });
});

describe('someone guessing PINs', () => {
  it('is banned for 3 minutes after 10 wrong PINs over any names, then twice as long for each further one, and reported each time', async () => {
    const guess = jest.fn().mockRejectedValue(new Error('monitor down')); // which must not reach the sign-in
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const cloud = await startCloud(guess);
    const mine = (await cloud.login('User 0', '1234')).body.token as string;
    for (let i = 1; i < 8; i++) await cloud.login('User ' + i, '1234');
    const from = { ip: '6.6.6.6' };
    for (let i = 0; i < 9; i++) expect((await cloud.login('User ' + (i % 8), '0000', from)).status).toBe(401);
    expect(guess).not.toHaveBeenCalled();
    for (const minutes of [3, 6, 12, 24, 48, 96, 192, 384, 768, 1440]) {
      expect((await cloud.login('User 1', '0000', from)).status).toBe(401);
      expect(guess).toHaveBeenLastCalledWith(expect.objectContaining({ app: 'Kimacha', kind: 'address', minutes, from: '6.6.6.6' }));
      expect(await cloud.login('User 7', '1234', from)).toEqual({ status: 429, body: { error: 'locked', retryAfterSec: minutes * 60 } });
      expect((await cloud.login('User 0', '1234', { ...from, token: mine })).status).toBe(200); // already signed in
      expect((await cloud.login('User 7', '1234')).status).toBe(200); // another address
      clock += minutes * 60_000;
    }
    expect(guess).toHaveBeenCalledTimes(10);
    for (let i = 0; i < 9; i++) expect((await cloud.login('User 1', '0000', from)).status).toBe(401); // a day later all is forgotten
    expect((await cloud.login('User 7', '1234', from)).status).toBe(200);
  });

  it('from many addresses at one account is reported, without the name', async () => {
    const guess = jest.fn().mockResolvedValue(true);
    const cloud = await startCloud(guess);
    await cloud.login('Ana', '1234');
    for (let i = 0; i < 50; i++) await cloud.login('Ana', '0000', { ip: '7.7.7.' + i });
    expect(guess.mock.calls).toEqual([[{ app: 'Kimacha', kind: 'account', fails: 50 }]]);
  });
});

describe('limits for one sender', () => {
  it('takes NEW_ACCOUNTS_PER_DAY accounts from one address (an IPv6 /64 is one), and again the next day', async () => {
    const cloud = await startCloud();
    for (let i = 0; i < NEW_ACCOUNTS_PER_DAY; i++) expect((await cloud.login('User ' + i, '1234', { ip: '2001:db8:1:2::' + i })).status).toBe(200);
    const full = await cloud.login('One more', '1234', { ip: '2001:db8:1:2::ffff' });
    expect(full.status).toBe(429);
    expect(full.body.error).toBe('signup_limit');
    expect((await cloud.login('User 1', '1234', { ip: '2001:db8:1:2::ffff' })).status).toBe(200); // signing in is not limited
    expect((await cloud.login('Elsewhere', '1234', { ip: '10.0.0.9' })).status).toBe(200);
    clock += 86_400_000;
    expect((await cloud.login('One more', '1234', { ip: '2001:db8:1:2::ffff' })).status).toBe(200);
  });

  it('counts the wrong PINs of one IPv6 line together', async () => {
    const cloud = await startCloud();
    await cloud.login('Ana', '1234');
    for (let i = 0; i < 10; i++) await cloud.login('Ana', '0000', { ip: '2001:db8:1:2::' + i });
    expect((await cloud.login('Ana', '0000', { ip: '2001:db8:1:2::99' })).status).toBe(429);
  });

  it.each([
    ['POST', '/api/login', SMALL_BODY_MAX_BYTES],
    ['POST', '/api/pin', SMALL_BODY_MAX_BYTES],
    ['POST', '/api/board/join', SMALL_BODY_MAX_BYTES],
    ['PUT', '/api/board/xp', SMALL_BODY_MAX_BYTES],
    ['POST', '/api/event', SMALL_BODY_MAX_BYTES],
    ['PUT', '/api/progress', PROGRESS_BODY_MAX_BYTES],
  ])('stops reading %s %s past its limit, without a Content-Length', async (method, path, max) => {
    const cloud = await startCloud();
    const token = (await cloud.login('Ana', '1234')).body.token as string;
    const chunk = new Uint8Array(64 * 1024).fill(32);
    let sent = 0;
    const endless = new ReadableStream({
      pull(c) {
        sent += chunk.length;
        c.enqueue(chunk);
      },
    });
    expect(await cloud.call(method, path, { token, raw: endless })).toEqual({ status: 413, body: { error: 'too_large' } });
    expect(sent).toBeLessThan(max + 4 * chunk.length);
  });

  it('still takes the largest save, with every character escaped', async () => {
    const cloud = await startCloud();
    const token = (await cloud.login('Ana', '1234')).body.token as string;
    expect((await cloud.call('PUT', '/api/progress', { token, body: { payload: '"'.repeat(1_000_000) } })).status).toBe(200);
  });
});
