/**
 * @jest-environment node
 */
// The looks' word pictures on the web, from the build script to the picture: every picture of the bundle has an address, and the
// Worker answers it with the very same file.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleWordArt } from '../../../cloud/wordArt';
import { WORD_ART_LOOKS } from '@/data/wordArtLooks';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const LOOKS = Object.keys(WORD_ART_LOOKS) as (keyof typeof WORD_ART_LOOKS)[];
let dist: string;
let web: typeof WORD_ART_LOOKS;

const env = {
  ASSETS: {
    fetch: async (req: Request) => {
      const file = path.join(dist, new URL(req.url).pathname);
      return fs.existsSync(file) ? new Response(new Uint8Array(fs.readFileSync(file))) : new Response('<html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    },
  },
};
const ask = (address: string, init?: RequestInit) => handleWordArt(new Request(`https://app.kimacha.com${address}`, init), env);
const address = (look: keyof typeof WORD_ART_LOOKS, key: string) => (web[look][key].source as { uri: string }).uri;

beforeAll(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'word-art-'));
  fs.mkdirSync(path.join(dist, 'content'));
  const script = "import('./scripts/lib/word-art-packs.mjs').then((m) => m.writeWordArtPacks('.', process.argv[1]))";
  execFileSync(process.execPath, ['-e', script, dist], { cwd: ROOT });
  (globalThis as { fetch?: unknown }).fetch = async (url: string) => ({
    ok: true,
    json: async () => (url === '/content/word-art.json' ? JSON.parse(fs.readFileSync(path.join(dist, url), 'utf8')) : {}),
  });
  await (require('@/lib/games/content/webPacks') as typeof import('@/lib/games/content/webPacks')).prefetchContentPacks();
  web = (require('../../../data/wordArtLooks.web') as typeof import('../../../data/wordArtLooks.web')).WORD_ART_LOOKS;
}, 60000);
afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

test('the web twin has the same keys in every look as the bundle', () => {
  expect(Object.keys(web).sort()).toEqual([...LOOKS].sort());
  for (const look of LOOKS) expect(Object.keys(web[look]).sort()).toEqual(Object.keys(WORD_ART_LOOKS[look]).sort());
});

test('the Worker answers an address with that picture, to be kept for good', async () => {
  for (const look of LOOKS) {
    const files = (fs.readdirSync(path.join(ROOT, 'assets/word-art', look), { recursive: true }) as string[]).filter((f) => f.endsWith('.webp'));
    for (const f of files.filter((f, i) => i % 97 === 0 || path.basename(f) === 'quiet.webp')) {
      const res = await ask(address(look, path.basename(f, '.webp')));
      const newer = path.join(ROOT, 'assets/word-art-newer', look, path.basename(f)); // data/wordArtNewer.ts
      const file = fs.existsSync(newer) ? newer : path.join(ROOT, 'assets/word-art', look, f);
      expect(Buffer.from(await res!.arrayBuffer()).equals(fs.readFileSync(file))).toBe(true);
      expect(res!.headers.get('Content-Type')).toBe('image/webp');
      expect(res!.headers.get('Cache-Control')).toContain('immutable');
    }
  }
});

test('what is not there is a 404 that is not kept, other addresses are left alone', async () => {
  const cat = address('folk', 'cat');
  for (const wrong of [cat.replace('/cat.', '/zz-nothing.'), cat.replace('/cat.', '/constructor.'), '/word-art/folk/999/cat.webp', '/word-art/../x', '/word-art/x']) {
    const res = await ask(wrong);
    if (wrong.includes('..')) expect(res).toBeNull();
    else expect([wrong, res!.status, res!.headers.get('Cache-Control')]).toEqual([wrong, 404, 'no-store']);
  }
  expect((await ask(cat, { method: 'POST' }))!.status).toBe(405);
  expect(await (await ask(cat, { method: 'HEAD' }))!.text()).toBe('');
  expect(await ask('/assets/x.webp')).toBeNull();
});
