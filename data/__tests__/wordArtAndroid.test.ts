// The looks' word pictures on Android: files in the APK's assets folder, not modules in the bundle (data/wordArtLooks.android.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORD_ART_LOOKS as BUNDLED } from '../wordArtLooks';
import { WORD_ART_LOOKS as ANDROID } from '../wordArtLooks.android';
import { WORD_ART_NEWER } from '../wordArtNewer';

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
    const inApk = LOOKS.flatMap((look) => Object.keys(ANDROID[look]).filter((key) => !WORD_ART_NEWER[look]?.[key]).map((key) => ANDROID[look][key]));
    const uris = inApk.map(({ source }) => (source as { uri: string }).uri);
    const newer = LOOKS.flatMap((look) => Object.keys(WORD_ART_NEWER[look] ?? {}));
    expect(uris.filter((uri) => !/^asset:\/word-art\/[a-z]+\/[a-z0-9-]+\.webp$/.test(uri) || !fs.existsSync(path.join(assets, uri.slice('asset:/'.length))))).toEqual([]);
    expect(count).toBe(uris.length + newer.length);
    const from = fs.readdirSync(path.join(ROOT, 'assets/word-art/race'), { recursive: true }).find((f) => path.basename(String(f)) === 'cat.webp');
    expect(fs.readFileSync(path.join(assets, 'word-art/race/cat.webp')).equals(fs.readFileSync(path.join(ROOT, 'assets/word-art/race', String(from))))).toBe(true);
  } finally {
    fs.rmSync(assets, { recursive: true, force: true });
  }
}, 60000);

it('a drawing newer than the APK is shown from the bundle, the same one on every platform', () => {
  const dir = path.join(ROOT, 'assets/word-art-newer');
  const files = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.webp')).map((f) => f.split(path.sep).join('/'));
  expect(files.sort()).toEqual(LOOKS.flatMap((look) => Object.keys(WORD_ART_NEWER[look] ?? {}).map((key) => `${look}/${key}.webp`)).sort());
  for (const look of LOOKS) {
    for (const [key, { source }] of Object.entries(WORD_ART_NEWER[look] ?? {})) {
      expect(ANDROID[look][key].source).toBe(source);
      expect(BUNDLED[look][key].source).toBe(source);
      const old = (fs.readdirSync(path.join(ROOT, 'assets/word-art', look), { recursive: true }) as string[]).filter((f) => path.basename(f) === `${key}.webp`);
      expect(old).toHaveLength(1);
    }
  }
});

it('the pictures left for the bundle stay far below what an APK can take as resources', () => {
  // 40,551 stopped the build of 4.3.6; a new look belongs into plugins/withWordArt.js
  const all = (fs.readdirSync(path.join(ROOT, 'assets'), { recursive: true }) as string[]).filter((f) => /\.(webp|png|jpe?g)$/.test(f)).map((f) => f.split(path.sep).join('/'));
  const bundled = all.filter((f) => !LOOKS.some((look) => f.startsWith(`word-art/${look}/`)));
  expect(bundled.length).toBeLessThan(15000);
});
