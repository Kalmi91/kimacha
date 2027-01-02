// Where learners get stuck, both ends: lib/steps.ts in a stand-in phone, the routes of cloud/worker.ts on a real SQLite (sql.js, as in boardWorker.test.ts).
import { fixFirst, parseSteps, STEPS_MAX_WRITES_PER_DAY, toStepUse, weekStart, type TaskRow } from '../../../cloud/steps';

jest.mock('cloudflare:workers', () => ({ 
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}), { virtual: true });
let mockPlay = false;
jest.mock('@/lib/selfUpdate', () => ({ selfUpdateAvailable: () => !mockPlay }));

let mockAppState: (next: string) => void;
jest.mock('@/lib/appBuild', () => ({ appBuildTag: () => 'v4.3.7 (169)' }));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    addEventListener: (_: string, listener: (next: string) => void) => {
      mockAppState = listener;
      return { remove: () => {} };
    },
  },
}));
const kept = new Map<string, string>(); // what the device remembers
global.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as unknown as Storage;

const KEY = 'k'.repeat(32);
const START = Date.UTC(2027, 0, 5, 12); // a Tuesday
let now = START;
let cloud: { call: (method: string, path: string, body?: unknown, token?: string) => Promise<{ status: number; body: any }>; rows: (q: string) => any[] };
let online = true;
const fetchMock = jest.fn();
const realFetch = global.fetch;

async function startCloud() {
  const SQL = await require('sql.js/dist/sql-asm.js')();
  const db = new SQL.Database();
  const exec = (query: string, ...bindings: unknown[]) => {
    const stmt = db.prepare(query);
    try {
      stmt.bind(bindings);
      const rows: any[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return { toArray: () => rows };
    } finally {
      stmt.free();
    }
  };
  const { KimachaUsers } = require('../../../cloud/worker');
  const obj = new KimachaUsers({ storage: { sql: { exec } } }, { ADMIN_KEY: KEY });
  cloud = {
    call: async (method, path, body, token) => {
      const res = await obj.fetch(new Request('https://cloud.test' + path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) }));
      return { status: res.status, body: await res.json() };
    },
    rows: (q) => exec(q).toArray(),
  };
}

/** A fresh start of the app on the same device. */
function startApp(): typeof import('@/lib/steps') {
  let lib!: typeof import('@/lib/steps');
  jest.isolateModules(() => {
    lib = require('@/lib/steps');
  });
  return lib;
}
const setNow = (at: number) => {
  now = at;
  jest.setSystemTime(at);
};
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
};
const admin = async () => (await cloud.call('GET', '/api/admin/steps', undefined, KEY)).body;
const use = async () => (await admin()).use.find((u: any) => u.platform === 'android');

beforeEach(async () => {
  now = START;
  online = true;
  mockPlay = false;
  kept.clear();
  // only the clock is a stand-in; the promises and setImmediate run for real
  jest.useFakeTimers({ now, doNotFake: ['setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
  await startCloud();
  fetchMock.mockReset().mockImplementation(async (url: string, init: { method: string; body: string }) => {
    if (!online) throw new Error('offline');
    const res = await cloud.call(init.method, new URL(url).pathname, JSON.parse(init.body));
    return { ok: res.status === 200, status: res.status };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  global.fetch = realFetch;
});

it('counts a device once a day, week and month, and ever', async () => {
  const day = async (at: number) => {
    setNow(at);
    startApp().startSteps();
    await settle();
  };
  await day(START);
  await day(START + 3_600_000);
  expect(await use()).toEqual({ platform: 'android', today: 1, week: 1, month: 1, all: 1 });
  await day(START + 86_400_000);
  expect(await use()).toEqual({ platform: 'android', today: 1, week: 1, month: 1, all: 1 });
  await day(Date.UTC(2027, 0, 11, 1)); // the next Monday
  expect(await use()).toEqual({ platform: 'android', today: 1, week: 1, month: 1, all: 1 });
  expect(cloud.rows('SELECT SUM(week) AS week, SUM(people) AS people FROM step_use')).toEqual([{ week: 2, people: 3 }]);
});

it('sums what goes wrong and where the app is left, with nothing that ties the steps together', async () => {
  const row = { platform: 'android', who: 'hu-es A1', place: 'grammar', text: '', good: 0, bad: 0, quits: 0, helped: 0, secs: 0, timed: 0, before: null };
  const app = startApp();
  app.startSteps();
  await settle();
  app.noteScreen('/grammar/ser-estar');
  app.setStepsLearner('hu', 'es', 'A1');
  app.nameScreen('Ser és estar');
  setNow(now + 9_000);
  app.noteHelp();
  app.noteAnswer('grammar', 'ser-estar/q1', false, { text: 'Ser és estar: Yo ___ aquí', wrong: 'soy' });
  setNow(now + 400_000); // away from the phone: no time for this one
  app.noteAnswer('grammar', 'ser-estar/q1', true);
  app.noteAnswer('words', 'es: la casa', false);
  app.takeBackAnswer('words', 'es: la casa', false);
  app.noteAnswer('grammar', 'ser-estar/q2', false, { wrong: '#accent' });
  app.noteFinish();
  mockAppState('background');
  await settle();
  const { tasks, screens, trails, levels, versions } = await admin();
  expect(tasks).toEqual([
    { ...row, item: 'ser-estar/q2', bad: 1, quits: 1, wrong: '#accent', wrongCount: 1 },
    { ...row, item: 'ser-estar/q1', text: 'Ser és estar: Yo ___ aquí', good: 1, bad: 1, helped: 1, secs: 9, timed: 1, wrong: 'soy', wrongCount: 1 },
  ]);
  expect(screens).toEqual([
    { platform: 'android', item: '/grammar/ser-estar', text: 'Ser és estar', opened: 1, started: 1, finished: 1, answers: 4, quits: 1 },
  ]);
  expect(levels).toEqual([{ place: 'grammar', level: 'A1', good: 1, bad: 2 }]);
  expect(versions).toEqual([{ platform: 'android', version: 'v4.3.7 (169)', uses: 1 }]);
  expect(trails).toEqual([]);
  // back after a minute: that was no leaving
  setNow(now + 60_000);
  mockAppState('active');
  await settle();
  expect((await admin()).screens[0].quits).toBe(0);
});

it('keeps the steps while offline, over a restart too, and sends each once', async () => {
  online = false;
  const app = startApp();
  app.startSteps();
  app.noteScreen('/');
  app.noteAnswer('words', 'es: el perro', false);
  mockAppState('background');
  await settle();
  online = true;
  startApp().startSteps();
  await settle();
  startApp().startSteps();
  await settle();
  expect((await admin()).tasks).toMatchObject([{ place: 'words', item: 'es: el perro', good: 0, bad: 1, quits: 1 }]);
  expect((await use()).all).toBe(1);
});

it('sends the steps in order only after a yes, under a code, and a no deletes them', async () => {
  const app = startApp();
  app.startSteps();
  app.noteScreen('/before');
  expect([app.trailAsked(), app.trailCode()]).toEqual([false, null]);
  app.setTrail(true);
  const code = app.trailCode()!;
  expect(code).toMatch(/^[a-z2-9]{8}$/);
  app.noteScreen('/speak');
  app.noteHelp();
  app.noteAnswer('listening', 'bar/q1', false, { wrong: 'no' });
  app.noteFinish();
  mockAppState('background');
  await settle();
  expect((await admin()).trails).toEqual([{ code, platform: 'android', last: now }]);
  const at = Math.floor(now / 1000);
  expect((await cloud.call('GET', `/api/admin/trail?code=${code}`, undefined, KEY)).body.steps).toEqual([
    [at, 'screen', '/speak', 'o'], [at, 'screen', '/speak', 'h'], [at, 'listening', 'bar/q1', 'w', 'no'], [at, 'screen', '/speak', 'f'], [at, 'screen', '/speak', 'l'],
  ]);
  online = false;
  app.setTrail(false);
  await settle();
  expect([app.trailAsked(), app.trailCode()]).toEqual([true, null]);
  online = true;
  startApp().startSteps();
  await settle();
  expect((await admin()).trails).toEqual([]);
});

it('sends nothing from the Play build, a development build, or with the switch off', async () => {
  const use1 = () => {
    const app = startApp();
    app.startSteps();
    app.noteScreen('/');
    app.noteAnswer('words', 'x', false);
    return app;
  };
  mockPlay = true;
  use1();
  mockPlay = false;
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', true);
  use1();
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
  startApp().setCounts(false);
  use1();
  mockAppState('background');
  await settle();
  expect(fetchMock).not.toHaveBeenCalled();
});

describe('the server', () => {
  const task = (over: object = {}) => ({ who: 'hu-es A1', place: 'words', item: 'es: sí', text: 'sí (igen)', good: 0, bad: 1, quits: 0, helped: 0, secs: 4, timed: 1, wrongs: { '#typo': 1 }, ...over });
  const report = (over: object = {}) => ({ platform: 'web', version: 'v4.3.7', use: null, tasks: [task()], screens: [], trail: null, ...over });

  it('refuses junk, and leaves out a wrong row', () => {
    for (const body of [null, [], {}, report({ platform: 'ios' }), report({ tasks: 'x' }), report({ screens: null })]) expect(parseSteps(body, START)).toBeNull();
    const bad = [{ place: 'other' }, { item: '' }, { item: 'a'.repeat(81) }, { good: -1 }, { secs: 1.5 }, { text: 5 }].map(task);
    const at = START / 1000;
    const trail = { code: 'abcdefgh', who: 'Anna', steps: [[at, 'words', 'x', 'w', '#typo'], [1, 'words', 'x', 'r'], [at, 'words', 'x', 'z'], [at, 'words', 'x'], [at, 'words', 'x', 'w', 5]] };
    const got = parseSteps(report({ version: '<b>', tasks: [task({ quits: -1, who: 'Anna', wrongs: { a: 1, b: -1, ['c'.repeat(61)]: 1 } }), ...bad, 'x'], trail }), START)!;
    expect(got.tasks).toEqual([task({ quits: -1, who: '', wrongs: [['a', 1]] })]);
    expect(got.trail).toEqual({ code: 'abcdefgh', who: '', steps: [[at, 'words', 'x', 'w', '#typo']] });
    expect(got.version).toBe('v?');
    expect(parseSteps(report({ trail: { ...trail, code: 'x; drop' } }), START)?.trail).toBeNull();
  });

  it('shows the wrong answer given most, and the share of wrong ones four weeks before', async () => {
    await cloud.call('POST', '/api/steps', report({ tasks: [task({ good: 3 })] }));
    setNow(now + 28 * 86_400_000);
    await cloud.call('POST', '/api/steps', report({ tasks: [task({ good: 2, bad: 4, wrongs: { '#typo': 1, '#accent': 3 } })] }));
    expect((await admin()).first).toMatchObject([{ item: 'es: sí', good: 2, bad: 4, wrong: '#accent', wrongCount: 3, before: 0.25 }]);
  });

  it('puts first what goes wrong most beyond one in five, with enough answers', () => {
    const row = (item: string, good: number, bad: number) => ({ item, good, bad }) as TaskRow;
    expect(fixFirst([row('few', 0, 4), row('fine', 80, 20), row('hard', 2, 8), row('harder', 20, 30)]).map((r) => r.item)).toEqual(['harder', 'hard']);
  });

  it('stops at the daily limit, and the app may send it again the next day', async () => {
    await cloud.call('POST', '/api/steps', report());
    cloud.rows(`UPDATE step_use SET writes = ${STEPS_MAX_WRITES_PER_DAY}`);
    expect((await cloud.call('POST', '/api/steps', report())).status).toBe(503);
    setNow(now + 86_400_000);
    expect((await cloud.call('POST', '/api/steps', report())).status).toBe(200);
  });

  it('deletes old weeks and trails, and shows the admin lists only with the key', async () => {
    await cloud.call('POST', '/api/steps', report({ trail: { code: 'abcdefgh', who: '', steps: [[START / 1000, 'words', 'x', 'r']] } }));
    setNow(now + 200 * 86_400_000);
    await cloud.call('POST', '/api/steps', report());
    expect(cloud.rows('SELECT week FROM step_tasks')).toEqual([{ week: '2027-07-19' }]);
    expect(cloud.rows('SELECT code FROM trails')).toEqual([]);
    for (const path of ['/api/admin/steps', '/api/admin/trail?code=abcdefgh']) expect((await cloud.call('GET', path, undefined, 'wrong')).status).toBe(401);
  });

  it('counts weeks from Monday and months over the new year', () => {
    const row = (day: string) => ({ day, platform: 'web', people: 1, week: 1, month: 1, first: 1 });
    expect(toStepUse([row('2027-01-03'), row('2027-01-04'), row('2026-12-31')], '2027-01-05')[0]).toEqual({ platform: 'web', today: 0, week: 1, month: 2, all: 3 });
    expect([weekStart('2027-01-03'), weekStart('2027-01-04'), weekStart('2027-01-05', 1)]).toEqual(['2026-12-28', '2027-01-04', '2026-12-28']);
  });
});
