/**
 * @jest-environment node
 */
// Forum routes under hostile input: injection text stays text, malformed requests are 400/404 and cost nothing, no
// error answer names an account. Harness of forumWorker.test.ts.
import * as fs from 'fs';
import * as path from 'path';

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

let sqlJs: Promise<any> | null = null;
let now = T0;

beforeEach(() => {
  now = T0;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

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
  const account = async (name: string): Promise<string> => (await call('POST', '/api/login', { name, pin: '123456' })).body.token;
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

const HOSTILE = ['<img src=x onerror=alert(1)>', "'; DROP TABLE forum_topics;--", '=HYPERLINK("x")'];

it.each(HOSTILE)('keeps %s as text, for readers and for the admin', async (text) => {
  const cloud = await startCloud();
  const a = await cloud.writer('anna');
  expect((await cloud.topic(a, text, text)).status).toBe(200);
  expect((await cloud.post(a, 1, text)).status).toBe(200);
  const open = (await cloud.open(1)).body;
  expect([open.topic.title, open.topic.body, open.posts[0].body]).toEqual([text, text, text]);
  expect((await cloud.list()).topics[0].title).toBe(text);
  expect((await cloud.items()).map((i) => i.body)).toEqual([text, text]);
  expect(cloud.rows('SELECT COUNT(*) AS n FROM forum_topics')).toEqual([{ n: 1 }]);
});

it('the admin page never builds HTML from a string', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../../cloud/admin.ts'), 'utf8');
  expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

it('answers 400 to a body that is not an object, and counts no message or report', async () => {
  const cloud = await startCloud();
  const a = await cloud.writer('anna');
  await cloud.topic(a);
  const day = () => cloud.rows("SELECT who, count FROM forum_day WHERE who NOT LIKE 'n%' ORDER BY who");
  const before = day();
  for (const route of ['nick', 'topic', 'post', 'report']) {
    for (const body of ['null', '[]', '7', '{"title":', '']) {
      const res = await cloud.raw('POST', '/api/forum/' + route, body, { Authorization: 'Bearer ' + a });
      expect([route, body, res]).toEqual([route, body, err(400, 'bad_input')]);
    }
  }
  expect(day()).toEqual(before);
});

it('answers 400 or 404 to a strange topic id or item kind, and counts nothing', async () => {
  const cloud = await startCloud();
  const a = await cloud.writer('anna');
  await cloud.topic(a);
  const day = () => cloud.rows('SELECT who, count FROM forum_day ORDER BY who');
  const before = day();
  for (const id of ['"1"', '1.5', '-1', '0', '1e300', 'true', '[1]']) {
    for (const [route, body] of [['post', `{"topicId":${id},"body":"x"}`], ['report', `{"kind":"topic","id":${id}}`]]) {
      const res = await cloud.raw('POST', '/api/forum/' + route, body, { Authorization: 'Bearer ' + a });
      expect([route, id, [400, 404].includes(res.status)]).toEqual([route, id, true]);
    }
  }
  expect(await cloud.open('01')).toEqual(err(400, 'bad_input'));
  expect(await cloud.call('DELETE', '/api/forum/item?kind=user&id=1', undefined, a)).toEqual(err(400, 'bad_input'));
  expect(await cloud.call('DELETE', '/api/forum/item?kind=topic&id=01', undefined, a)).toEqual(err(400, 'bad_input'));
  expect(day()).toEqual(before);
  expect(cloud.rows('SELECT COUNT(*) AS n FROM forum_posts')).toEqual([{ n: 0 }]);
});

it('no error answer carries the account name', async () => {
  const cloud = await startCloud();
  const bare = await cloud.account('nonick');
  const a = await cloud.writer('secretaccount', 'Public');
  const b = await cloud.writer('other', 'Second');
  await cloud.topic(a);
  await cloud.post(b, 1);
  cloud.answers.length = 0;
  const statuses = new Set<number>();
  const note = async (res: Promise<{ status: number }>) => statuses.add((await res).status);

  await note(cloud.topic('wrong-token'));
  await note(cloud.nick(a, 'Again')); // 409 has_nick
  await note(cloud.nick(b, 'secretaccount'));
  await note(cloud.topic(bare));
  await note(cloud.post(b, 99));
  await note(cloud.open(99, b));
  await note(cloud.remove(b, 'topic', 1));
  await note(cloud.remove(a, 'topic', 1)); // 409 has_replies
  await note(cloud.report(a, 'topic', 1));
  await note(cloud.raw('POST', '/api/forum/topic', 'x'.repeat(40 * 1024), { Authorization: 'Bearer ' + a }));
  await cloud.admin('POST', '/ban', { kind: 'topic', id: 1 });
  cloud.answers.pop();
  await note(cloud.topic(a));
  for (let i = 0; i < 12; i++) await note(cloud.nick(a, '!'));

  expect([...statuses].sort()).toEqual([400, 401, 403, 404, 409, 413, 429]);
  for (const text of cloud.answers) expect(text).not.toMatch(/secretaccount|name_key/i);
});
