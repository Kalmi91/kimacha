/**
 * @jest-environment node
 */
// The move of the web app to a new address (cloud/move.ts): handleMove with real Request objects, and the two pages' inline
// scripts run for real in `vm` against a fake localStorage, location and document. Not covered: a real browser's form post.
import vm from 'vm';
import { handleMove } from '../../../cloud/move';

const APP = 'https://app.kimacha.com';
const OLD = 'https://kimacha.kichata.workers.dev';
const ENV = { APP_ORIGIN: APP, OLD_ORIGIN: OLD };

const SESSION = 'kimacha.cloud.session';
const STORED = { 'kimacha.resume': '{"lesson":3}', [SESSION]: '{"name":"Ana","token":"secret-token"}' };

const navigate = (url: string, headers: Record<string, string> = { 'Sec-Fetch-Mode': 'navigate' }, method = 'GET') => new Request(url, { method, headers });

function postMove(fields: Record<string, string>, origin: string | null = OLD): Request {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return new Request(`${APP}/move`, { method: 'POST', headers: origin === null ? {} : { Origin: origin }, body: form });
}

// The page's scripts that a browser would run (the JSON block is data, not code).
const inlineScripts = (html: string) => [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)].filter((m) => !m[1].includes('application/json')).map((m) => m[2]);

function makeStorage(initial: Record<string, string> = {}, failOn: string[] = []) {
  const map = new Map(Object.entries(initial));
  const writes: string[] = [];
  return {
    map,
    writes,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failOn.includes(k)) throw new Error('QuotaExceededError');
      writes.push(k);
      map.set(k, v);
    },
  };
}

type Element = { tag: string; children: Element[]; submitted: boolean; [key: string]: any };

function run(html: string, storage: unknown, at = `${OLD}/`) {
  const url = new URL(at);
  const replaced: string[] = [];
  const forms: Element[] = [];
  const data = html.match(/<script type="application\/json" id="kimacha-move">([\s\S]*?)<\/script>/);
  const element = (tag: string): Element => {
    const el: Element = { tag, children: [], submitted: false };
    el.appendChild = (c: Element) => el.children.push(c);
    el.submit = () => {
      el.submitted = true;
    };
    return el;
  };
  const scripts = inlineScripts(html);
  expect(scripts).toHaveLength(1);
  vm.runInNewContext(scripts[0], {
    localStorage: storage,
    location: { pathname: url.pathname, search: url.search, hash: url.hash, replace: (to: string) => replaced.push(to) },
    document: {
      createElement: element,
      body: { appendChild: (f: Element) => forms.push(f) },
      getElementById: (id: string) => (id === 'kimacha-move' && data ? { textContent: data[1] } : null),
    },
  });
  return { replaced, forms };
}

const fieldsOf = (form: Element): Record<string, string> => Object.fromEntries(form.children.map((c) => [c.name, c.value]));

async function handOver(): Promise<string> {
  const res = await handleMove(navigate(`${OLD}/`), ENV);
  return res!.text();
}

async function arrival(state: Record<string, string>, to = '/'): Promise<string> {
  const res = await handleMove(postMove({ state: JSON.stringify(state), to }), ENV);
  expect(res!.status).toBe(200);
  return res!.text();
}

async function expectHome(req: Request) {
  const res = await handleMove(req, ENV);
  expect(res!.status).toBe(303);
  expect(res!.headers.get('Location')).toBe('/');
}

describe('handleMove: when the move is off or the request is not part of it', () => {
  it('is off without OLD_ORIGIN, without APP_ORIGIN, and when both are the same', async () => {
    for (const env of [{ APP_ORIGIN: APP }, { OLD_ORIGIN: OLD }, { APP_ORIGIN: APP, OLD_ORIGIN: APP }, {}]) {
      for (const req of [navigate(`${OLD}/`), navigate(`${APP}/`), navigate(`${APP}/move`), postMove({ state: '{}', to: '/' })]) {
        expect(await handleMove(req, env)).toBeNull();
      }
    }
  });

  it('gives the hand-over page to a navigation at the old address', async () => {
    for (const headers of [{ 'Sec-Fetch-Mode': 'navigate' }, { Accept: 'text/html,application/xhtml+xml' }] as Record<string, string>[]) {
      const res = await handleMove(navigate(`${OLD}/learn?x=1`, headers), ENV);
      expect(res!.status).toBe(200);
      expect(res!.headers.get('Cache-Control')).toBe('no-store');
      const html = await res!.text();
      expect(html).toContain(`<link rel="canonical" href="${APP}/">`);
      expect(html).toContain(`<a href="${APP}/">`);
    }
  });

  it('leaves a fetch of an open tab, a POST and every other page alone', async () => {
    expect(await handleMove(navigate(`${OLD}/`, { 'Sec-Fetch-Mode': 'cors', Accept: 'text/html' }), ENV)).toBeNull();
    expect(await handleMove(navigate(`${OLD}/`, { 'Sec-Fetch-Mode': 'same-origin' }), ENV)).toBeNull();
    expect(await handleMove(navigate(`${OLD}/`, { Accept: '*/*' }), ENV)).toBeNull();
    expect(await handleMove(navigate(`${OLD}/`, { 'Sec-Fetch-Mode': 'navigate' }, 'POST'), ENV)).toBeNull();
    expect(await handleMove(navigate(`${APP}/`), ENV)).toBeNull();
  });
});

describe('the hand-over script', () => {
  it('goes straight to the same place at the new address when nothing is stored', async () => {
    const out = run(await handOver(), makeStorage({ 'kimacha-admin-key': 'k' }), `${OLD}/learn?a=1#top`);
    expect(out.replaced).toEqual([`${APP}/learn?a=1#top`]);
    expect(out.forms).toHaveLength(0);
  });

  it('posts every entry but the admin key, with no stored value in a URL', async () => {
    const out = run(await handOver(), makeStorage({ ...STORED, 'kimacha-admin-key': 'admin-secret' }), `${OLD}/learn?a=1#top`);
    expect(out.replaced).toEqual([]);
    expect(out.forms).toHaveLength(1);
    const [form] = out.forms;
    expect(form).toMatchObject({ tag: 'form', method: 'post', action: `${APP}/move`, enctype: 'multipart/form-data', submitted: true });
    expect(form.children.map((c) => c.type)).toEqual(['hidden', 'hidden']);
    const fields = fieldsOf(form);
    expect(JSON.parse(fields.state)).toEqual(STORED);
    expect(fields.to).toBe('/learn?a=1#top');
  });

  it('only moves the browser on when the storage throws', async () => {
    const broken = {
      get length(): number {
        throw new Error('SecurityError');
      },
    };
    const out = run(await handOver(), broken);
    expect(out.replaced).toEqual([`${APP}/`]);
    expect(out.forms).toHaveLength(0);
  });
});

describe('/move at the new address', () => {
  it('refuses another origin, no origin, and GET', async () => {
    await expectHome(postMove({ state: '{}', to: '/' }, 'https://evil.example'));
    await expectHome(postMove({ state: '{}', to: '/' }, APP));
    await expectHome(postMove({ state: '{}', to: '/' }, null));
    await expectHome(new Request(`${APP}/move`, { headers: { Origin: OLD } }));
  });

  it('refuses a broken, mistyped, missing or oversized state and a body that is no form', async () => {
    await expectHome(postMove({ state: '{nope', to: '/' }));
    await expectHome(postMove({ state: '["a"]', to: '/' }));
    await expectHome(postMove({ state: 'null', to: '/' }));
    await expectHome(postMove({ state: '{"a":1}', to: '/' }));
    await expectHome(postMove({ to: '/' }));
    await expectHome(postMove({ state: JSON.stringify({ a: 'x'.repeat(6_000_000) }), to: '/' }));
    await expectHome(new Request(`${APP}/move`, { method: 'POST', headers: { Origin: OLD, 'Content-Type': 'application/json' }, body: '{}' }));
  });

  it('keeps the arrival page out of caches and search, without the admin key', async () => {
    const res = await handleMove(postMove({ state: JSON.stringify({ 'kimacha-admin-key': 'admin-secret', a: 'b' }), to: '/' }), ENV);
    expect(res!.headers.get('Cache-Control')).toBe('no-store');
    expect(res!.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res!.text()).not.toContain('admin-secret');
  });

  it('never goes on to another site', async () => {
    for (const to of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/move', `${APP}//evil.example`, '/.//evil.example']) {
      const out = run(await arrival(STORED, to), makeStorage(), `${APP}/move`);
      expect(out.replaced).toEqual(['/']);
    }
  });

  it('cannot be broken out of by a stored value', async () => {
    const value = '</script><script>alert(1)</script>\u2028\u2029';
    const html = await arrival({ a: value }, '/x?q="><script>alert(1)</script>');
    expect(html.match(/<script/g)).toHaveLength(2);
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    expect(html).not.toMatch(/[\u2028\u2029]/);
    const storage = makeStorage();
    run(html, storage, `${APP}/move`);
    expect(storage.map.get('a')).toBe(value);
  });
});

describe('the arrival script', () => {
  it('writes every entry, the session first, sets the marker and goes to `to`', async () => {
    const storage = makeStorage();
    const out = run(await arrival(STORED, '/learn?a=1#top'), storage, `${APP}/move`);
    expect(storage.writes).toEqual([SESSION, 'kimacha.resume', 'kimacha.moved']);
    expect(Object.fromEntries(storage.map)).toEqual({ ...STORED, 'kimacha.moved': '1' });
    expect(out.replaced).toEqual(['/learn?a=1#top']);
  });

  it('writes nothing over an earlier hand-over', async () => {
    const storage = makeStorage({ 'kimacha.moved': '1' });
    const out = run(await arrival(STORED), storage, `${APP}/move`);
    expect([...storage.map.keys()]).toEqual(['kimacha.moved']);
    expect(out.replaced).toEqual(['/']);
  });

  it('keeps a sign-in made at the new address', async () => {
    const storage = makeStorage({ [SESSION]: 'own' });
    const out = run(await arrival(STORED), storage, `${APP}/move`);
    expect(Object.fromEntries(storage.map)).toEqual({ [SESSION]: 'own', 'kimacha.moved': '1' });
    expect(out.replaced).toEqual(['/']);
  });

  it('writes the rest and goes on when one entry cannot be written', async () => {
    const storage = makeStorage({}, ['kimacha.resume']);
    const out = run(await arrival({ ...STORED, other: 'x' }), storage, `${APP}/move`);
    expect(storage.writes).toEqual([SESSION, 'other', 'kimacha.moved']);
    expect(out.replaced).toEqual(['/']);
  });

  it('brings the storage across from end to end', async () => {
    const out = run(await handOver(), makeStorage(STORED), `${OLD}/learn?a=1`);
    const res = await handleMove(postMove(fieldsOf(out.forms[0])), ENV);
    const storage = makeStorage();
    const end = run(await res!.text(), storage, `${APP}/move`);
    expect(Object.fromEntries(storage.map)).toEqual({ ...STORED, 'kimacha.moved': '1' });
    expect(end.replaced).toEqual(['/learn?a=1']);
  });
});
