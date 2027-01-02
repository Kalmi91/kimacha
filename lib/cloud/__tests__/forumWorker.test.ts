/**
 * @jest-environment node
 */
// The forum routes of cloud/worker.ts's Durable Object (cloud/forum.ts), run for real under jest on a real SQLite (the harness
// of newsWorker.test.ts).
import { FORUM_POSTS_PER_PAGE, FORUM_TOPICS_PER_PAGE } from '../../../cloud/logic';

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
const T0 = Date.UTC(2026, 11, 21, 12, 0, 0);
const DAY = 86_400_000;

let sqlJs: Promise<any> | null = null;
let dbs: { close(): void }[] = []; // all in the one small memory of sql.js
let now = T0;

beforeEach(() => {
  now = T0;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const db of dbs) db.close();
  dbs = [];
});

async function startCloud() {
  const SQL = await (sqlJs ??= initSqlJs());
  const db = new SQL.Database();
  dbs.push(db);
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
  const { KimachaUsers } = jest.requireActual<{ KimachaUsers: new (ctx: unknown, env: unknown) => { fetch(req: Request): Promise<Response> } }>('../../../cloud/worker');
  const obj = new KimachaUsers({ storage: { sql } }, { ADMIN_KEY: KEY });
  const answers: string[] = [];
  const call = async (method: string, path: string, body?: unknown, token?: string, ip = '1.1.1.1') => {
    const headers: Record<string, string> = { 'CF-Connecting-IP': ip };
    if (token !== undefined) headers.Authorization = 'Bearer ' + token;
    const res = await obj.fetch(new Request('https://cloud.test' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    const text = await res.text();
    if (!path.startsWith('/api/admin') && path !== '/api/login' && !path.startsWith('/api/board')) answers.push(text);
    return { status: res.status, body: JSON.parse(text) as any };
  };
  const account = async (name: string): Promise<string> => (await call('POST', '/api/login', { name, pin: '1234' })).body.token;
  // an account that already chose its nick
  const writer = async (name: string, nick = name + ' nick'): Promise<string> => {
    const token = await account(name);
    await call('POST', '/api/forum/nick', { nick }, token);
    return token;
  };
  const topic = (token: string, title = 'A title', body = 'A body', ip?: string) => call('POST', '/api/forum/topic', { title, body }, token, ip);
  const post = (token: string, topicId: unknown, body = 'A reply', ip?: string) => call('POST', '/api/forum/post', { topicId, body }, token, ip);
  const report = (token: string, kind: string, id: number) => call('POST', '/api/forum/report', { kind, id }, token);
  const remove = (token: string, kind: string, id: number) => call('DELETE', `/api/forum/item?kind=${kind}&id=${id}`, undefined, token);
  const list = async (token?: string, page = 0) => (await call('GET', '/api/forum?page=' + page, undefined, token)).body;
  const open = (id: number | string, token?: string, page = 0) => call('GET', `/api/forum/topic?id=${id}&page=${page}`, undefined, token);
  const admin = (method: string, path = '', body?: unknown, key = KEY) => call(method, '/api/admin/forum' + path, body, key);
  const items = async () => (await admin('GET')).body.items as any[];
  const rows = (query: string): any[] => sql.exec(query).toArray();
  const raw = async (method: string, path: string, body: unknown, headers: Record<string, string> = {}) => {
    const res = await obj.fetch(new Request('https://cloud.test' + path, { method, headers, body, duplex: 'half' } as any));
    return { status: res.status, body: (await res.json()) as any };
  };
  const nick = (token: string, value: unknown, ip?: string) => call('POST', '/api/forum/nick', { nick: value }, token, ip);
  return { raw, nick, call, account, writer, topic, post, report, remove, list, open, admin, items, rows, answers };
}

const err = (status: number, error: string) => ({ status, body: { error } });

describe('forum: tokens and nick', () => {
  it('answers 401 without a web token, also to a board device token, and writes nothing', async () => {
    const cloud = await startCloud();
    const device = (await cloud.call('POST', '/api/board/join', { name: 'phone' })).body.token as string;
    expect(device).toBeTruthy();
    const routes: [string, string, unknown?][] = [
      ['GET', '/api/forum/me'],
      ['POST', '/api/forum/nick', { nick: 'Nick' }],
      ['POST', '/api/forum/topic', { title: 'Title', body: 'Body' }],
      ['POST', '/api/forum/post', { topicId: 1, body: 'x' }],
      ['POST', '/api/forum/report', { kind: 'topic', id: 1 }],
      ['DELETE', '/api/forum/item?kind=topic&id=1'],
    ];
    for (const [method, path, body] of routes) {
      for (const token of [undefined, 'nope', device]) expect(await cloud.call(method, path, body, token)).toEqual(err(401, 'bad_token'));
    }
    expect(cloud.rows('SELECT * FROM forum_names')).toEqual([]);
    expect(cloud.rows('SELECT * FROM forum_topics')).toEqual([]);
  });

  it('chooses a nick once', async () => {
    const cloud = await startCloud();
    const token = await cloud.account('kati');
    expect((await cloud.call('GET', '/api/forum/me', undefined, token)).body).toEqual({ nick: null, banned: false });
    expect(await cloud.call('POST', '/api/forum/nick', { nick: ' Zöld  Béka ' }, token)).toEqual({ status: 200, body: { nick: 'Zöld Béka' } });
    expect((await cloud.call('GET', '/api/forum/me', undefined, token)).body).toEqual({ nick: 'Zöld Béka', banned: false });
    expect(await cloud.call('POST', '/api/forum/nick', { nick: 'Other' }, token)).toEqual(err(409, 'has_nick'));
  });

  it('refuses a bad, own, taken or reserved nick', async () => {
    const cloud = await startCloud();
    await cloud.writer('anna', 'Zöld Béka');
    await cloud.account('pisti');
    const token = await cloud.account('Kati Néni');
    const choose = (nick: unknown) => cloud.call('POST', '/api/forum/nick', { nick }, token);
    expect(await choose('an​na')).toEqual(err(400, 'bad_input'));
    expect(await choose('<b>')).toEqual(err(400, 'bad_input'));
    expect(await choose(' kati  NÉNI ')).toEqual(err(400, 'own_name'));
    now += DAY;
    for (const nick of ['zöld béka', 'Zold.Beka', 'ZÖLDBÉKA', 'PISTI', 'Kimacha', 'Kimácha', 'K.i.m.a.c.h.a', 'ADMIN ', 'Kálmán', 'moderator']) {
      expect([nick, await choose(nick)]).toEqual([nick, err(409, 'name_taken')]);
    }
    expect(cloud.rows('SELECT * FROM forum_names')).toHaveLength(1);
  });
});

describe('forum: reading and writing', () => {
  it('is readable by anyone, marks the own items, and never names an account', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('secretalice', 'Alice N');
    const b = await cloud.writer('secretbob', 'Bob N');
    expect(await cloud.list()).toEqual({ topics: [], more: false });
    expect(await cloud.topic(a, '  My title ', ' Line one\nLine two ')).toEqual({ status: 200, body: { id: 1 } });
    now += 1000;
    expect(await cloud.post(b, 1)).toEqual({ status: 200, body: { id: 1 } });
    await cloud.admin('POST', '/post', { topicId: 1, body: 'Official answer' });
    expect(cloud.rows("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'forum_%'")).toHaveLength(2);
    expect((await cloud.list()).topics).toEqual([{ id: 1, title: 'My title', nick: 'Alice N', official: false, createdAt: T0, lastAt: T0 + 1000, replies: 2, mine: false }]);
    expect((await cloud.list(a)).topics[0].mine).toBe(true);
    expect((await cloud.open(1, b)).body).toEqual({
      topic: { id: 1, title: 'My title', body: 'Line one\nLine two', nick: 'Alice N', official: false, createdAt: T0, mine: false },
      posts: [
        { id: 1, body: 'A reply', nick: 'Bob N', official: false, createdAt: T0 + 1000, mine: true },
        { id: 2, body: 'Official answer', nick: 'Kimacha', official: true, createdAt: T0 + 1000, mine: false },
      ],
      more: false,
    });
    expect((await cloud.list('not-a-token')).topics[0].mine).toBe(false);
    for (const answer of cloud.answers) expect(answer).not.toMatch(/secret|name_key|account/);
  });

  it('pages topics (newest message first) and replies (oldest first)', async () => {
    const cloud = await startCloud();
    for (let i = 1; i <= FORUM_TOPICS_PER_PAGE + 1; i++) await cloud.admin('POST', '/post', { title: 'Topic ' + i, body: 'B' });
    now += 1000;
    for (let i = 1; i <= FORUM_POSTS_PER_PAGE + 1; i++) await cloud.admin('POST', '/post', { topicId: 1, body: 'R' + i });
    const first = await cloud.list();
    expect([first.more, first.topics.length, first.topics[0].id, first.topics[1].id]).toEqual([true, FORUM_TOPICS_PER_PAGE, 1, FORUM_TOPICS_PER_PAGE + 1]);
    const second = await cloud.list(undefined, 1);
    expect([second.more, second.topics.map((t: any) => t.id)]).toEqual([false, [2]]);
    const posts = (await cloud.open(1)).body;
    expect([posts.more, posts.posts.length, posts.posts[0].body]).toEqual([true, FORUM_POSTS_PER_PAGE, 'R1']);
    const rest = (await cloud.open(1, undefined, 1)).body;
    expect([rest.more, rest.posts.map((p: any) => p.body)]).toEqual([false, ['R' + (FORUM_POSTS_PER_PAGE + 1)]]);
  });

  it('answers 400 for a bad page or id and 404 for a missing topic', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    for (const path of ['/api/forum?page=-1', '/api/forum?page=x', '/api/forum?page=', '/api/forum/topic', '/api/forum/topic?id=1.5', '/api/forum/topic?id=1&page=01']) {
      expect([path, await cloud.call('GET', path)]).toEqual([path, err(400, 'bad_input')]);
    }
    expect(await cloud.open(9)).toEqual(err(404, 'not_found'));
    expect(await cloud.post(a, 9)).toEqual(err(404, 'not_found'));
    expect(await cloud.post(a, '1')).toEqual(err(400, 'bad_input'));
    expect(await cloud.call('DELETE', '/api/forum/item?kind=users&id=1', undefined, a)).toEqual(err(400, 'bad_input'));
    expect(await cloud.call('DELETE', '/api/forum/item?kind=topic&id=-1', undefined, a)).toEqual(err(400, 'bad_input'));
    expect(await cloud.call('POST', '/api/forum/report', { kind: 'topic', id: '1' }, a)).toEqual(err(400, 'bad_input'));
  });

  it('checks ban, then nick, then content, then the limit', async () => {
    const cloud = await startCloud();
    const bare = await cloud.account('bare');
    expect(await cloud.topic(bare, '', '')).toEqual(err(409, 'no_nick'));
    expect(await cloud.post(bare, 'x', '')).toEqual(err(409, 'no_nick'));
    const a = await cloud.writer('anna');
    await cloud.topic(a);
    await cloud.admin('POST', '/ban', { kind: 'topic', id: 1 });
    expect(await cloud.topic(a, '', '')).toEqual(err(403, 'banned'));
    expect(await cloud.post(a, 'x', '')).toEqual(err(403, 'banned'));
    for (let i = 0; i < 25; i++) await cloud.topic(bare);
    expect(cloud.rows("SELECT count FROM forum_day WHERE who = 'u:bare'")).toEqual([]);
  });

  it.each<[string, unknown, unknown]>([
    ['a short title', 'ab', 'Body'],
    ['a long title', 'x'.repeat(101), 'Body'],
    ['an empty body', 'Title', '   '],
    ['a long body', 'Title', 'x'.repeat(2001)],
    ['a control character', 'Title', 'a\u0000b'],
    ['a title that is not text', 5, 'Body'],
  ])('answers 400 for %s', async (_name, title, body) => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    expect(await cloud.call('POST', '/api/forum/topic', { title, body }, a)).toEqual(err(400, 'bad_input'));
    expect(cloud.rows("SELECT who FROM forum_day WHERE who NOT IN ('n:anna', 'nip:1.1.1.1')")).toEqual([]); // the two rows of the nick try
  });

  it('limits an account to 20 messages a day, refused ones not counted', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    await cloud.topic(a);
    expect((await cloud.topic(a, 'x', 'y')).status).toBe(400);
    for (let i = 1; i < 20; i++) expect((await cloud.post(a, 1, 'r', `2.0.0.${i}`)).status).toBe(200);
    expect(await cloud.post(a, 1, 'r', '3.0.0.1')).toEqual({ status: 429, body: { error: 'locked', retryAfterSec: 43200 } });
    expect((await cloud.topic(a, 'Title', 'Body', '3.0.0.1')).status).toBe(429);
    // the refused ones counted against neither the account nor the address
    expect(cloud.rows("SELECT * FROM forum_day WHERE who = 'ip:3.0.0.1'")).toEqual([]);
    now += DAY;
    expect((await cloud.post(a, 1)).status).toBe(200);
  });

  it('limits an address to 40 messages a day over all accounts, and drops old counters on the next write', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    const c = await cloud.writer('cili');
    await cloud.topic(a);
    for (let i = 1; i < 20; i++) await cloud.post(a, 1);
    for (let i = 0; i < 20; i++) expect((await cloud.post(b, 1)).status).toBe(200);
    expect((await cloud.post(c, 1)).status).toBe(429);
    expect(cloud.rows("SELECT * FROM forum_day WHERE who = 'u:cili'")).toEqual([]);
    expect((await cloud.post(c, 1, 'r', '4.4.4.4')).status).toBe(200);
    now += DAY;
    await cloud.call('POST', '/api/forum/nick', { nick: 'x' }, a);
    expect(cloud.rows('SELECT who, day FROM forum_day ORDER BY who')).toEqual([{ who: 'n:anna', day: '2026-12-22' }, { who: 'nip:1.1.1.1', day: '2026-12-22' }]);
  });
});

describe('forum: reports and deleting', () => {
  it('takes one report per account, none on own or official items, 20 a day', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    await cloud.admin('POST', '/post', { topicId: 1, body: 'Official' });
    expect(await cloud.report(a, 'topic', 1)).toEqual(err(400, 'bad_input'));
    expect(await cloud.report(b, 'post', 1)).toEqual(err(400, 'bad_input'));
    expect(await cloud.report(b, 'post', 99)).toEqual(err(404, 'not_found'));
    expect(await cloud.report(b, 'topic', 1)).toEqual({ status: 200, body: {} });
    expect(await cloud.report(b, 'topic', 1)).toEqual({ status: 200, body: {} });
    expect((await cloud.items()).find((i) => i.kind === 'topic').reports).toBe(1);
    for (let i = 2; i <= 21; i++) await cloud.admin('POST', '/post', { title: 'Official', body: 'B' });
    cloud.rows("UPDATE forum_topics SET official = 0, name_key = 'anna' WHERE id > 1");
    for (let id = 2; id <= 20; id++) expect((await cloud.report(b, 'topic', id)).status).toBe(200);
    expect((await cloud.report(b, 'topic', 21)).body).toEqual({ error: 'locked', retryAfterSec: 43200 });
    expect((await cloud.report(b, 'topic', 1)).status).toBe(200);
    expect(cloud.rows('SELECT * FROM forum_reports')).toHaveLength(20);
  });

  it('lets an author delete only own items; an answered topic stays', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    now += 1000;
    await cloud.post(a, 1);
    now += 1000;
    await cloud.post(b, 1);
    now += 1000;
    await cloud.post(a, 1);
    expect(await cloud.remove(b, 'topic', 1)).toEqual(err(404, 'not_found'));
    expect(await cloud.remove(b, 'post', 1)).toEqual(err(404, 'not_found'));
    expect(await cloud.remove(a, 'post', 99)).toEqual(err(404, 'not_found'));
    expect(await cloud.remove(a, 'topic', 1)).toEqual(err(409, 'has_replies'));
    await cloud.report(b, 'post', 3);
    expect(await cloud.remove(a, 'post', 3)).toEqual({ status: 200, body: {} });
    expect(cloud.rows('SELECT * FROM forum_reports')).toEqual([]);
    expect((await cloud.list()).topics[0]).toMatchObject({ replies: 2, lastAt: T0 + 2000 });
    await cloud.remove(b, 'post', 2);
    await cloud.remove(a, 'post', 1);
    expect((await cloud.list()).topics[0]).toMatchObject({ replies: 0, lastAt: T0 });
  });

  it('deletes an own topic with the own replies and every report on them', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    await cloud.post(a, 1);
    await cloud.report(b, 'topic', 1);
    await cloud.report(b, 'post', 1);
    expect(await cloud.remove(a, 'topic', 1)).toEqual({ status: 200, body: {} });
    for (const table of ['forum_topics', 'forum_posts', 'forum_reports']) expect(cloud.rows('SELECT * FROM ' + table)).toEqual([]);
  });

  it('does not delete a topic the owner answered', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    await cloud.topic(a);
    await cloud.admin('POST', '/post', { topicId: 1, body: 'Official' });
    expect(await cloud.remove(a, 'topic', 1)).toEqual(err(409, 'has_replies'));
  });
});

describe('forum: admin', () => {
  it('refuses a wrong key on every admin route', async () => {
    const cloud = await startCloud();
    await cloud.admin('POST', '/post', { title: 'Title', body: 'Body' });
    const routes: [string, string, unknown?][] = [
      ['GET', ''],
      ['DELETE', '/item?kind=topic&id=1'],
      ['POST', '/clear', { kind: 'topic', id: 1 }],
      ['POST', '/ban', { kind: 'topic', id: 1 }],
      ['DELETE', '/ban?kind=topic&id=1'],
      ['POST', '/post', { title: 'Title', body: 'Body' }],
    ];
    for (const [method, path, body] of routes) expect(await cloud.admin(method, path, body, 'x'.repeat(32))).toEqual(err(401, 'bad_token'));
    expect(cloud.rows('SELECT * FROM forum_topics')).toHaveLength(1);
  });

  it('lists reported items first, then the newest, with the account, at most 100', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna', 'Ann');
    const b = await cloud.writer('bela', 'Bel');
    await cloud.topic(a, 'First');
    now += 1000;
    await cloud.post(b, 1, 'Reply');
    now += 1000;
    await cloud.admin('POST', '/post', { title: 'Official', body: 'B' });
    await cloud.report(b, 'topic', 1);
    const items = await cloud.items();
    expect(items.map((i) => [i.kind, i.id])).toEqual([['topic', 1], ['topic', 2], ['post', 1]]);
    expect(items[0]).toEqual({ kind: 'topic', id: 1, topicId: 1, title: 'First', body: 'A body', nick: 'Ann', account: 'anna', official: false, createdAt: T0, reports: 1, banned: false });
    expect(items[1]).toMatchObject({ nick: 'Kimacha', official: true, account: null });
    expect(items[2]).toMatchObject({ topicId: 1, title: 'First', body: 'Reply', nick: 'Bel', account: 'bela' });
    for (let i = 0; i < 100; i++) await cloud.admin('POST', '/post', { topicId: 1, body: 'r' });
    const many = await cloud.items();
    expect([many.length, many[0].kind, many[0].id, many[0].reports]).toEqual([101, 'topic', 1, 1]);
  });

  it('clears reports, bans, unbans, and refuses a ban of an official item', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    await cloud.report(b, 'topic', 1);
    expect(await cloud.admin('POST', '/clear', { kind: 'topic', id: 1 })).toEqual({ status: 200, body: {} });
    expect((await cloud.items())[0].reports).toBe(0);
    expect(await cloud.admin('POST', '/ban', { kind: 'topic', id: 1 })).toEqual({ status: 200, body: {} });
    expect((await cloud.items())[0].banned).toBe(true);
    expect((await cloud.call('GET', '/api/forum/me', undefined, a)).body.banned).toBe(true);
    expect(await cloud.admin('DELETE', '/ban?kind=topic&id=1')).toEqual({ status: 200, body: {} });
    expect((await cloud.topic(a)).status).toBe(200);
    await cloud.admin('POST', '/post', { title: 'Official', body: 'B' });
    expect(await cloud.admin('POST', '/ban', { kind: 'topic', id: 3 })).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('DELETE', '/ban?kind=topic&id=3')).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('POST', '/ban', { kind: 'post', id: 9 })).toEqual(err(404, 'not_found'));
    expect(await cloud.admin('POST', '/ban', { kind: 'x', id: 1 })).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('POST', '/clear', { kind: 'topic', id: 1.5 })).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('DELETE', '/item?kind=topic&id=abc')).toEqual(err(400, 'bad_input'));
  });

  it('deletes a topic with all replies and their reports, and posts officially without a limit', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    await cloud.post(b, 1);
    await cloud.report(a, 'post', 1);
    await cloud.report(b, 'topic', 1);
    expect(await cloud.admin('DELETE', '/item?kind=topic&id=1')).toEqual({ status: 200, body: {} });
    for (const table of ['forum_topics', 'forum_posts', 'forum_reports']) expect(cloud.rows('SELECT * FROM ' + table)).toEqual([]);
    expect(await cloud.admin('POST', '/post', { title: 'Title', body: 'Body' })).toEqual({ status: 200, body: { id: 2 } });
    for (let i = 0; i < 45; i++) expect((await cloud.admin('POST', '/post', { topicId: 2, body: 'r' })).status).toBe(200);
    expect(await cloud.admin('POST', '/post', { topicId: 9, body: 'r' })).toEqual(err(404, 'not_found'));
    expect(await cloud.admin('POST', '/post', { title: 'x', body: 'r' })).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('POST', '/post', { topicId: -1, body: 'r' })).toEqual(err(400, 'bad_input'));
  });

  it('answers 405 for a wrong method', async () => {
    const cloud = await startCloud();
    const paths = ['/api/forum', '/api/forum/me', '/api/forum/nick', '/api/forum/topic', '/api/forum/post', '/api/forum/report', '/api/forum/item'];
    for (const path of [...paths, '/api/admin/forum', '/api/admin/forum/item', '/api/admin/forum/clear', '/api/admin/forum/ban', '/api/admin/forum/post', '/api/admin/forum/author']) {
      expect([path, (await cloud.call('PUT', path, {}, KEY)).status]).toEqual([path, 405]);
    }
  });
});

describe('forum: request size', () => {
  const big = JSON.stringify({ title: 'Title', body: 'x'.repeat(33 * 1024) });
  const routes: [string, string][] = [
    ['POST', '/api/forum/nick'],
    ['POST', '/api/forum/topic'],
    ['POST', '/api/forum/post'],
    ['POST', '/api/forum/report'],
    ['DELETE', '/api/forum/item?kind=topic&id=1'],
    ['DELETE', '/api/admin/forum/item?kind=topic&id=1'],
    ['POST', '/api/admin/forum/clear'],
    ['POST', '/api/admin/forum/ban'],
    ['DELETE', '/api/admin/forum/ban?kind=topic&id=1'],
    ['POST', '/api/admin/forum/post'],
    ['DELETE', '/api/admin/forum/author?kind=topic&id=1'],
  ];

  it('answers 413 above 32 KB before looking at the token, whatever Content-Length says', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    for (const [method, path] of routes) {
      for (const token of [undefined, path.startsWith('/api/admin') ? KEY : a]) {
        for (const length of [undefined, String(big.length), '10']) {
          const headers: Record<string, string> = {};
          if (token) headers.Authorization = 'Bearer ' + token;
          if (length) headers['Content-Length'] = length;
          expect([path, length, await cloud.raw(method, path, big, headers)]).toEqual([path, length, err(413, 'bad_input')]);
        }
      }
    }
    expect(cloud.rows('SELECT * FROM forum_topics')).toEqual([]);
  });

  it('stops reading a long body at the limit', async () => {
    const cloud = await startCloud();
    let sent = 0;
    // 1 MB, not endless: without the limit a test that never ends eats the machine's memory
    const long = new ReadableStream({
      pull(controller) {
        if (sent >= 1024 * 1024) return controller.close();
        sent += 1024;
        controller.enqueue(new Uint8Array(1024));
      },
    });
    expect(await cloud.raw('POST', '/api/forum/topic', long)).toEqual(err(413, 'bad_input'));
    expect(sent).toBeLessThan(40 * 1024);
  });

  it('takes a body under the limit, and leaves the login and save routes as they were', async () => {
    const cloud = await startCloud();
    const login = await cloud.call('POST', '/api/login', { name: 'anna', pin: '1234', padding: 'x'.repeat(40 * 1024) });
    expect(login.status).toBe(200);
    expect((await cloud.call('PUT', '/api/progress', { payload: 'x'.repeat(100 * 1024) }, login.body.token)).status).toBe(200);
    expect((await cloud.nick(login.body.token, 'Anna N')).status).toBe(200);
    expect((await cloud.topic(login.body.token, 'Title', 'é'.repeat(2000))).status).toBe(200);
  });
});

describe('forum: text', () => {
  it.each<[string, string, string]>([
    ['only zero width spaces in the title', '\u200B\u200B\u200B', 'Body'],
    ['only Hangul fillers in the title', '\u3164\u3164\u3164', 'Body'],
    ['only blank braille in the title', '\u2800\u2800\u2800', 'Body'],
    ['a body with nothing to see', 'Title', '\u3164 \u2800'],
    ['a right-to-left override in the body', 'Title', 'a\u202Eb'],
    ['an isolate in the title', 'Ti\u2066tle', 'Body'],
    ['a newline in the title', 'Ti\ntle', 'Body'],
    ['a tab in the title', 'Ti\ttle', 'Body'],
    ['a title too long before trimming', 'Title' + ' '.repeat(400), 'Body'],
    ['a body too long before trimming', 'Title', 'Body' + ' '.repeat(8000)],
  ])('refuses %s', async (_name, title, body) => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    expect(await cloud.topic(a, title, body)).toEqual(err(400, 'bad_input'));
  });

  it('takes an emoji-only reply and counts a decomposed accent as one character', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    expect((await cloud.topic(a, 'e\u0301'.repeat(100), 'e\u0301'.repeat(2000))).status).toBe(200);
    for (const body of ['\u{1F600}', '\u{1F1ED}\u{1F1FA}', '?']) expect([body, (await cloud.post(a, 1, body)).status]).toEqual([body, 200]);
  });
});

describe('forum: nick look-alikes and tries', () => {
  it.each(['\u041Aimacha', '\uFF2B\uFF49\uFF4D\uFF41\uFF43\uFF48\uFF41', 'k\u0131macha', 'K1macha', 'Klmacha', 'ADM1N', '4dm1n', 'm0derat0r', 'Ka1man', '\u00B5ser', 'anna\u0667'])(
    'refuses %s',
    async (value) => {
      const cloud = await startCloud();
      const res = await cloud.nick(await cloud.account('anna'), value);
      expect(['bad_input', 'name_taken']).toContain(res.body.error);
      expect(cloud.rows('SELECT * FROM forum_names')).toEqual([]);
    },
  );

  it.each(['Kati N\u00E9ni', '\u0141ukasz', '\u0218tefan', 'anna_7'])('takes %s', async (value) => {
    const cloud = await startCloud();
    expect(await cloud.nick(await cloud.account('someone'), value)).toEqual({ status: 200, body: { nick: value } });
  });

  it('refuses the own account name also without accents and punctuation', async () => {
    const cloud = await startCloud();
    const a = await cloud.account('kati néni');
    for (const value of ['Kati.Neni', 'KATINENI', 'kati_néni']) expect(await cloud.nick(a, value)).toEqual(err(400, 'own_name'));
  });

  it('allows 10 tries a day for an account, the refused ones counted', async () => {
    const cloud = await startCloud();
    const a = await cloud.account('anna');
    for (let i = 0; i < 10; i++) expect((await cloud.nick(a, '!')).status).toBe(400);
    expect(await cloud.nick(a, 'Fine')).toEqual({ status: 429, body: { error: 'locked', retryAfterSec: 43200 } });
    now += DAY;
    expect((await cloud.nick(a, 'Fine')).status).toBe(200);
  });

  it('allows 40 tries a day for an address', async () => {
    const cloud = await startCloud();
    for (const name of ['aa', 'bb', 'cc', 'dd']) {
      const token = await cloud.account(name);
      for (let i = 0; i < 10; i++) await cloud.nick(token, '!');
    }
    const last = await cloud.account('ee');
    expect((await cloud.nick(last, 'Fine')).status).toBe(429);
    expect((await cloud.nick(last, 'Fine', '5.5.5.5')).status).toBe(200);
  });
});

describe('forum: addresses and the whole forum', () => {
  const counted = (cloud: Awaited<ReturnType<typeof startCloud>>) => cloud.rows("SELECT who, count FROM forum_day WHERE who LIKE 'ip:%' ORDER BY who");

  it('counts an IPv6 /64 as one address and a mapped IPv4 as the IPv4 address', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    await cloud.topic(a, 'Title', 'Body', '2001:db8:1:2:aaaa::1');
    await cloud.post(a, 1, 'r', '2001:0DB8:0001:0002:ffff:ffff:ffff:ffff');
    await cloud.post(a, 1, 'r', '2001:db8:1:3::1');
    await cloud.post(a, 1, 'r', '::ffff:1.2.3.4');
    await cloud.post(a, 1, 'r', '1.2.3.4');
    await cloud.post(a, 1, 'r', '::ffff:102:304');
    expect(counted(cloud)).toEqual([
      { who: 'ip:1.2.3.4', count: 3 },
      { who: 'ip:2001:db8:1:2', count: 2 },
      { who: 'ip:2001:db8:1:3', count: 1 },
    ]);
    expect(cloud.rows("SELECT who FROM forum_day WHERE who LIKE 'nip:%'")).toEqual([{ who: 'nip:1.1.1.1' }]);
  });

  it('stops at 500 messages a day over everybody, not for the owner', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    cloud.rows("INSERT INTO forum_day (who, day, count) VALUES ('all', '2026-12-21', 499)");
    expect((await cloud.topic(a)).status).toBe(200);
    expect(await cloud.post(a, 1)).toEqual({ status: 429, body: { error: 'locked', retryAfterSec: 43200 } });
    expect((await cloud.admin('POST', '/post', { topicId: 1, body: 'Official' })).status).toBe(200);
    expect(cloud.rows("SELECT count FROM forum_day WHERE who IN ('all', 'u:anna') ORDER BY count")).toEqual([{ count: 1 }, { count: 500 }]);
  });
});

describe('forum: banned, admin list, author removal', () => {
  it('refuses a report of a banned account, which may still delete its own', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(a);
    await cloud.topic(b);
    await cloud.admin('POST', '/ban', { kind: 'topic', id: 2 });
    expect(await cloud.report(b, 'topic', 1)).toEqual(err(403, 'banned'));
    expect(cloud.rows('SELECT * FROM forum_reports')).toEqual([]);
    expect((await cloud.remove(b, 'topic', 2)).status).toBe(200);
  });

  it('lists the 100 most reported and the 100 newest, each once, the reported first', async () => {
    const cloud = await startCloud();
    for (let i = 1; i <= 230; i++) {
      now += 1000;
      await cloud.admin('POST', '/post', { title: 'Topic ' + i, body: 'B' });
    }
    const report = (id: number, who: string) => cloud.rows(`INSERT INTO forum_reports (kind, item_id, name_key, created_at) VALUES ('topic', ${id}, '${who}', 0)`);
    for (let id = 1; id <= 105; id++) report(id, 'x');
    report(1, 'y');
    report(230, 'x');
    const ids = (await cloud.items()).map((i) => i.id);
    const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => from - i);
    // reported: 1 (two reports), 230, then 105..8; newest: 229..131
    expect(ids).toEqual([1, 230, ...range(105, 8), ...range(229, 131)]);
  });

  it('removes everything of an author and keeps the ban; other topics stay right', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('anna');
    const b = await cloud.writer('bela');
    await cloud.topic(b, 'Bela one'); // topic 1
    now += 1000;
    await cloud.post(b, 1, 'bela reply'); // post 1
    await cloud.topic(a, 'Anna one'); // topic 2
    await cloud.post(b, 2, 'bela on anna'); // post 2
    now += 1000;
    await cloud.post(a, 1, 'anna reply'); // post 3
    await cloud.report(a, 'topic', 1);
    await cloud.report(b, 'topic', 2);
    await cloud.report(b, 'post', 3);
    await cloud.admin('POST', '/ban', { kind: 'topic', id: 2 });
    expect(await cloud.admin('DELETE', '/author?kind=post&id=3')).toEqual({ status: 200, body: {} });
    expect((await cloud.list()).topics).toEqual([expect.objectContaining({ id: 1, replies: 1, lastAt: T0 + 1000 })]);
    expect((await cloud.open(1)).body.posts.map((p: any) => p.body)).toEqual(['bela reply']);
    expect(cloud.rows('SELECT id FROM forum_posts')).toEqual([{ id: 1 }]);
    expect(cloud.rows('SELECT * FROM forum_reports')).toEqual([]);
    expect(cloud.rows("SELECT * FROM forum_day WHERE who IN ('u:anna', 'r:anna', 'n:anna')")).toEqual([]);
    expect(cloud.rows('SELECT name_key FROM forum_names')).toEqual([{ name_key: 'bela' }]);
    expect((await cloud.call('GET', '/api/forum/me', undefined, a)).body).toEqual({ nick: null, banned: true });
    expect((await cloud.call('GET', '/api/forum/me', undefined, b)).body.banned).toBe(false);
  });

  it('refuses the author removal for an official, missing or malformed item and a wrong key', async () => {
    const cloud = await startCloud();
    await cloud.admin('POST', '/post', { title: 'Official', body: 'B' });
    expect(await cloud.admin('DELETE', '/author?kind=topic&id=1')).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('DELETE', '/author?kind=topic&id=9')).toEqual(err(404, 'not_found'));
    expect(await cloud.admin('DELETE', '/author?kind=x&id=1')).toEqual(err(400, 'bad_input'));
    expect(await cloud.admin('DELETE', '/author?kind=topic&id=1', undefined, 'x'.repeat(32))).toEqual(err(401, 'bad_token'));
    expect(cloud.rows('SELECT * FROM forum_topics')).toHaveLength(1);
  });
});

describe('forum: full pages', () => {
  it('says there is no more at exactly a full page of topics and of replies', async () => {
    const cloud = await startCloud();
    for (let i = 1; i <= FORUM_TOPICS_PER_PAGE; i++) await cloud.admin('POST', '/post', { title: 'Topic ' + i, body: 'B' });
    for (let i = 1; i <= FORUM_POSTS_PER_PAGE; i++) await cloud.admin('POST', '/post', { topicId: 1, body: 'R' });
    const list = await cloud.list();
    expect([list.topics.length, list.more]).toEqual([FORUM_TOPICS_PER_PAGE, false]);
    const topic = (await cloud.open(1)).body;
    expect([topic.posts.length, topic.more]).toEqual([FORUM_POSTS_PER_PAGE, false]);
  });
});

describe('forum: the list of bans', () => {
  it('keeps a ban liftable by account after the author items are gone', async () => {
    const cloud = await startCloud();
    const a = await cloud.writer('Kati N\u00E9ni', 'Zold Beka');
    await cloud.topic(a);
    await cloud.admin('POST', '/ban', { kind: 'topic', id: 1 });
    await cloud.admin('DELETE', '/author?kind=topic&id=1');
    expect((await cloud.admin('GET')).body).toEqual({ items: [], bans: [{ account: 'Kati N\u00E9ni', createdAt: T0 }] });
    expect(await cloud.admin('DELETE', '/ban?account=' + encodeURIComponent('  KATI  n\u00E9ni '), undefined, 'x'.repeat(32))).toEqual(err(401, 'bad_token'));
    expect(await cloud.admin('DELETE', '/ban?account=' + encodeURIComponent('  KATI  n\u00E9ni '))).toEqual({ status: 200, body: {} });
    expect((await cloud.admin('GET')).body.bans).toEqual([]);
    await cloud.nick(a, 'Zold Beka');
    expect((await cloud.topic(a)).status).toBe(200);
    expect(await cloud.admin('DELETE', '/ban?account=' + encodeURIComponent('kati n\u00E9ni'))).toEqual(err(404, 'not_found'));
    expect(await cloud.admin('DELETE', '/ban?account=')).toEqual(err(404, 'not_found'));
  });

  it('lists at most 200 bans, newest first, with the key of an account that is gone', async () => {
    const cloud = await startCloud();
    for (let i = 1; i <= 201; i++) cloud.rows(`INSERT INTO forum_bans (name_key, created_at) VALUES ('gone${i}', ${i})`);
    const { bans } = (await cloud.admin('GET')).body;
    expect([bans.length, bans[0], bans[199]]).toEqual([200, { account: 'gone201', createdAt: 201 }, { account: 'gone2', createdAt: 2 }]);
  });
});
