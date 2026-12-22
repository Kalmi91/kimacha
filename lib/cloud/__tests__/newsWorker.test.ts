// The news routes of cloud/worker.ts's Durable Object, run for real under jest on a real SQLite (the harness of
// boardWorker.test.ts).
import { NEWS_BODY_MAX, NEWS_LIST_MAX, NEWS_TITLE_MAX } from '../../../cloud/logic';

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
const EN = { title: 'New version', body: 'Line one\nLine two' };

let sqlJs: Promise<any> | null = null;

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
  const call = async (method: string, path: string, body?: unknown, key?: string) => {
    const res = await obj.fetch(
      new Request('https://cloud.test' + path, {
        method,
        headers: key === undefined ? {} : { Authorization: 'Bearer ' + key },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: res.status, body: (await res.json()) as any };
  };
  return {
    call,
    add: (texts: unknown, key = KEY) => call('POST', '/api/admin/news', { texts }, key),
    remove: (id: number | string, key = KEY) => call('DELETE', '/api/admin/news?id=' + id, undefined, key),
    list: async () => (await call('GET', '/api/news')).body.items as any[],
    count: () => sql.exec('SELECT id FROM news').toArray().length,
  };
}

describe('news routes', () => {
  it('lists without a token, newest first, at most NEWS_LIST_MAX', async () => {
    const cloud = await startCloud();
    expect(await cloud.list()).toEqual([]);
    for (let i = 1; i <= NEWS_LIST_MAX + 1; i++) await cloud.add({ en: { title: `T${i}`, body: 'B' } });
    const items = await cloud.list();
    expect(items).toHaveLength(NEWS_LIST_MAX);
    expect(items[0]).toEqual({ id: NEWS_LIST_MAX + 1, createdAt: expect.any(Number), texts: { en: { title: `T${NEWS_LIST_MAX + 1}`, body: 'B' } } });
    expect(items[NEWS_LIST_MAX - 1].id).toBe(2);
  });

  it('creates and deletes with the admin key; texts are trimmed, empty and unknown languages left out', async () => {
    const cloud = await startCloud();
    const res = await cloud.add({ en: { title: ' New version ', body: ' Line one\nLine two ' }, hu: { title: '  ', body: '' }, fr: { title: 'x', body: 'y' } });
    expect(res).toEqual({ status: 200, body: { id: 1, createdAt: expect.any(Number) } });
    expect((await cloud.list())[0].texts).toEqual({ en: EN });
    expect(await cloud.remove(1)).toEqual({ status: 200, body: {} });
    expect(await cloud.remove(99)).toEqual({ status: 200, body: {} });
    expect(await cloud.list()).toEqual([]);
  });

  it('refuses a wrong or missing key and writes nothing', async () => {
    const cloud = await startCloud();
    await cloud.add({ en: EN });
    expect(await cloud.add({ en: EN }, 'x'.repeat(32))).toEqual({ status: 401, body: { error: 'bad_token' } });
    expect((await cloud.call('POST', '/api/admin/news', { texts: { en: EN } })).status).toBe(401);
    expect((await cloud.remove(1, 'x'.repeat(32))).status).toBe(401);
    expect(cloud.count()).toBe(1);
  });

  it.each<[string, unknown]>([
    ['no texts', undefined],
    ['missing English', { hu: EN }],
    ['empty English', { en: { title: ' ', body: ' ' } }],
    ['a half-filled language', { en: EN, hu: { title: 'Cím', body: '' } }],
    ['a title too long', { en: { title: 'x'.repeat(NEWS_TITLE_MAX + 1), body: 'B' } }],
    ['a body too long', { en: EN, de: { title: 'T', body: 'x'.repeat(NEWS_BODY_MAX + 1) } }],
    ['a title that is not text', { en: { title: 5, body: 'B' } }],
  ])('answers 400 for %s', async (_name, texts) => {
    const cloud = await startCloud();
    expect(await cloud.add(texts)).toEqual({ status: 400, body: { error: 'bad_input' } });
    expect(cloud.count()).toBe(0);
  });

  it('takes texts exactly at the limits', async () => {
    const cloud = await startCloud();
    expect((await cloud.add({ en: { title: 'x'.repeat(NEWS_TITLE_MAX), body: 'y'.repeat(NEWS_BODY_MAX) } })).status).toBe(200);
  });

  it.each(['', 'abc', '0', '-1', '1.5'])('answers 400 for the delete id "%s"', async (id) => {
    const cloud = await startCloud();
    await cloud.add({ en: EN });
    expect(await cloud.remove(id)).toEqual({ status: 400, body: { error: 'bad_input' } });
    expect(cloud.count()).toBe(1);
  });

  it('answers 405 for a wrong method', async () => {
    const cloud = await startCloud();
    expect((await cloud.call('POST', '/api/news', {})).status).toBe(405);
    expect((await cloud.call('GET', '/api/admin/news', undefined, KEY)).status).toBe(405);
  });

  it('never reuses an id after the newest one is deleted', async () => {
    const cloud = await startCloud();
    await cloud.add({ en: EN });
    await cloud.add({ en: EN });
    await cloud.remove(2);
    expect((await cloud.add({ en: EN })).body.id).toBe(3);
  });
});
