// Does this pull request need a new APK? (`npm run apk:check`)
//
// Small updates carry only JS and assets to the phones (scripts/app-update.mjs). A change of the native part, or of a picture that
// lies in the APK, blocks every small update until a new APK is built and installed: found out at release time, it means a build in
// a hurry (the redrawn bat, PR 556). So the pull request says it, and goes on only when it is meant.
//
// Base -> HEAD. Counts as native: the looks' word pictures in assets/word-art/<look>, plugins/, modules/, patches/, app.json except
// the version numbers, and an added, removed or changed npm package with Android code. Meant: a commit in base..HEAD with a line
// `Needs-new-apk: <why>`.
// With `--really` a reason does not help: can this commit go out as a small update to the app of the base (the emulator check).
// Exit: 0 clean or meant, 1 a new APK would be needed, 2 the check itself could not run. Base: $APK_BASE or origin/main.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LOOKS } = createRequire(import.meta.url)('../plugins/withWordArt.js');

const NATIVE = [
  { path: new RegExp(`^assets/word-art/(${LOOKS.join('|')})/`), why: 'this picture lies in the APK: leave the old file, put the new one in assets/word-art-newer and list it in data/wordArtNewer.ts' },
  { path: /^(plugins|modules)\/(?!.*__tests__)/, why: 'native code' },
  { path: /^(patches\/|scripts\/patch-)/, why: 'patches a package' },
];

/** app.json without what every release changes. */
export function nativeConfig(text) {
  const { version, ...expo } = JSON.parse(text).expo;
  const { versionCode, ...android } = expo.android ?? {};
  return JSON.stringify({ ...expo, android });
}

/** A package for some computers only (fsevents: macOS) is never built into the app. */
const forComputersOnly = (p) => !!p.os && !p.os.includes('android');

/** Packages of a package-lock.json that can be in the app, name (its folder) -> version. */
const packagesOf = (lock) => new Map(Object.entries(JSON.parse(lock).packages).filter(([dir, p]) => dir && !p.dev && !forComputersOnly(p)).map(([dir, p]) => [dir, p.version]));

/** The packages whose version differs between two package-lock.json texts. */
export function changedPackages(before, after) {
  const [a, b] = [packagesOf(before), packagesOf(after)];
  return [...new Set([...a.keys(), ...b.keys()])].filter((dir) => a.get(dir) !== b.get(dir));
}

/**
 * What needs a new APK: [{ path, why }]. files: changed paths; read(rev, path): the file at 'base' or 'head';
 * isNative(dir): whether the package in that node_modules folder has Android code (null: it is not installed, so nobody can tell).
 */
export function findNative(files, read, isNative) {
  const out = [];
  for (const file of files) {
    const rule = NATIVE.find((r) => r.path.test(file));
    if (rule) out.push({ path: file, why: rule.why });
    if (file === 'app.json' && nativeConfig(read('base', file)) !== nativeConfig(read('head', file))) out.push({ path: file, why: 'the native configuration' });
    if (file === 'package-lock.json') {
      for (const dir of changedPackages(read('base', file), read('head', file))) {
        const native = isNative(dir);
        if (native !== false) out.push({ path: dir, why: native ? 'a package with Android code' : 'a package that is gone, which may have had Android code' });
      }
    }
  }
  return out;
}

/** The reasons given by `Needs-new-apk: <why>` lines in commit messages. */
export const reasonsIn = (log) => [...log.matchAll(/^Needs-new-apk: *(\S.*?)\s*$/gm)].map((m) => m[1]);

function main() {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 << 20 });
  const base = git('merge-base', process.env.APK_BASE || 'origin/main', 'HEAD').trim();
  const files = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean);
  const isNative = (dir) => {
    const at = path.join(ROOT, dir);
    if (!fs.existsSync(at)) return null;
    return ['android', 'expo-module.config.json', 'react-native.config.js'].some((f) => fs.existsSync(path.join(at, f)));
  };
  const found = findNative(files, (rev, file) => git('show', `${rev === 'base' ? base : 'HEAD'}:${file}`), isNative);
  if (!found.length) return console.log('apk check: clean, a small update can carry this');
  const reasons = process.argv.includes('--really') ? [] : reasonsIn(git('log', '--format=%B', `${base}..HEAD`));
  console.log(found.slice(0, 20).map((f) => `  ${f.path}: ${f.why}`).join('\n') + (found.length > 20 ? `\n  and ${found.length - 20} more` : ''));
  if (reasons.length) return console.log(`apk check: needs a new APK, and it is meant: ${reasons.join('; ')}`);
  console.log('apk check: this blocks every small update until a new APK is out. If that is meant, say so in a commit message: Needs-new-apk: <why>');
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (e) {
    console.error(`apk check: could not run: ${e.message}`);
    process.exitCode = 2;
  }
}
