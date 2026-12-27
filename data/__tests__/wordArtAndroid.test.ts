// The looks' word pictures on Android: files in the APK's assets folder, not modules in the bundle (data/wordArtLooks.android.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORD_ART_LOOKS as BUNDLED } from '../wordArtLooks';
import { WORD_ART_LOOKS as ANDROID } from '../wordArtLooks.android';

const { copyWordArt, LOOKS } = require('../../plugins/withWordArt') as { copyWordArt: (root: string, assets: string) => number; LOOKS: (keyof typeof BUNDLED)[] };
const ROOT = path.resolve(__dirname, '..', '..');

it('Android has the same looks and keys as the bundle (else run: node scripts/word-art-keys.mjs)', () => {
  expect([...LOOKS].sort()).toEqual(Object.keys(BUNDLED).sort());
  for (const look of LOOKS) expect(Object.keys(ANDROID[look]).sort()).toEqual(Object.keys(BUNDLED[look]).sort());
});

it('every address is a file that the plugin puts into the APK, and no other file goes there', () => {
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'word-art-'));
  try {
    const count = copyWordArt(ROOT, assets);
    const uris = LOOKS.flatMap((look) => Object.values(ANDROID[look]).map(({ source }) => (source as { uri: string }).uri));
    expect(uris.filter((uri) => !/^asset:\/word-art\/[a-z]+\/[a-z0-9-]+\.webp$/.test(uri) || !fs.existsSync(path.join(assets, uri.slice('asset:/'.length))))).toEqual([]);
    expect(count).toBe(uris.length);
    const from = fs.readdirSync(path.join(ROOT, 'assets/word-art/race'), { recursive: true }).find((f) => path.basename(String(f)) === 'cat.webp');
    expect(fs.readFileSync(path.join(assets, 'word-art/race/cat.webp')).equals(fs.readFileSync(path.join(ROOT, 'assets/word-art/race', String(from))))).toBe(true);
  } finally {
    fs.rmSync(assets, { recursive: true, force: true });
  }
}, 60000);

it('the pictures left for the bundle stay far below what an APK can take as resources', () => {
  // 40,551 stopped the build of 4.3.6; a new look belongs into plugins/withWordArt.js
  const all = (fs.readdirSync(path.join(ROOT, 'assets'), { recursive: true }) as string[]).filter((f) => /\.(webp|png|jpe?g)$/.test(f)).map((f) => f.split(path.sep).join('/'));
  const bundled = all.filter((f) => !LOOKS.some((look) => f.startsWith(`word-art/${look}/`)));
  expect(bundled.length).toBeLessThan(15000);
});
