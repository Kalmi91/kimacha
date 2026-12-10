// The web build (`npx expo export -p web`) stops on a deep react-native import such as
// 'react-native/Libraries/Components/TextInput/TextInputState': on the web react-native is react-native-web, and Expo
// refuses its native-only files ("Importing native-only module ... on web"). It came in on 12-09 with
// lib/learn/useFocusOnNewCard.ts and no check saw it, because the smoke workflow only bundled for Android.
// Rule: a file that imports a react-native/... path must never be the one Metro picks on the web: it is a
// .native/.android/.ios file, or it has a .web sibling that the web build takes instead.

import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'components', 'constants', 'lib', 'modules', 'store'];

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

// from 'react-native/...', require('react-native/...'), import('react-native/...'); not 'react-native' or 'react-native-web'.
const DEEP_RN_IMPORT = /(?:\bfrom\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|\bimport\s+)['"]react-native\//;

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__' || e.name === 'node_modules') continue;
      out.push(...walk(p));
    } else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

// The file Metro takes on the web for this path is another one (its .web sibling), or none (a native-only file).
function neverPickedOnWeb(file: string): boolean {
  const m = /^(.*?)(\.(native|android|ios|web))?\.(tsx?)$/.exec(file);
  if (!m) return false;
  const [, stem, , platform] = m;
  if (platform === 'web') return false;
  if (platform) return true;
  return fs.existsSync(`${stem}.web.ts`) || fs.existsSync(`${stem}.web.tsx`);
}

describe('native-only imports on the web', () => {
  const files = SOURCE_DIRS.flatMap((d) => walk(path.join(ROOT, d)));

  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it('no file the web build picks imports a react-native/... path', () => {
    const offenders = files
      .filter((f) => DEEP_RN_IMPORT.test(stripComments(fs.readFileSync(f, 'utf8'))))
      .filter((f) => !neverPickedOnWeb(f))
      .map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
    expect(offenders).toEqual([]);
  });

  it('the pattern sees every import form and only the deep ones', () => {
    const hits = [
      "const S = require('react-native/Libraries/Components/TextInput/TextInputState').default;",
      "import S from 'react-native/Libraries/Components/TextInput/TextInputState';",
      "import 'react-native/Libraries/Core/InitializeCore';",
      "const S = await import('react-native/Libraries/Utilities/Platform');",
    ];
    const misses = ["import { View } from 'react-native';", "import { View } from 'react-native-web';", "// require('react-native/Libraries/X')"];
    for (const src of hits) expect(DEEP_RN_IMPORT.test(stripComments(src))).toBe(true);
    for (const src of misses) expect(DEEP_RN_IMPORT.test(stripComments(src))).toBe(false);
  });
});
