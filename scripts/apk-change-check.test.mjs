// node --test: jest does not transform .mjs, like scripts/frozen-check.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';

import { changedPackages, findNative, nativeConfig, reasonsIn } from './apk-change-check.mjs';

const app = (expo) => JSON.stringify({ expo: { version: '4.3.7', android: { versionCode: 169, permissions: ['CAMERA'] }, ...expo } });
const lock = (packages) => JSON.stringify({ packages: { '': {}, ...packages } });
const none = () => {
  throw new Error('not expected to be read');
};

test('a changed picture inside the APK is found, the other pictures are not', () => {
  const files = ['assets/word-art/line/1/bat.webp', 'assets/word-art/rooftop/1/bat.webp', 'assets/word-art-newer/line/bat.webp', 'data/wordArtNewer.ts'];
  assert.deepEqual(findNative(files, none, none).map((f) => f.path), ['assets/word-art/line/1/bat.webp']);
});

test('native code is found, its tests are not', () => {
  const files = ['plugins/withWordArt.js', 'plugins/__tests__/withWordArt.test.ts', 'modules/app-installer/android/A.kt', 'scripts/patch-expo-speech.mjs', 'lib/sm2.ts'];
  assert.deepEqual(findNative(files, none, none).map((f) => f.path), ['plugins/withWordArt.js', 'modules/app-installer/android/A.kt', 'scripts/patch-expo-speech.mjs']);
});

test('app.json counts only beyond the version numbers', () => {
  assert.equal(nativeConfig(app()), nativeConfig(app({ version: '4.3.8', android: { versionCode: 170, permissions: ['CAMERA'] } })));
  const read = (rev) => (rev === 'base' ? app() : app({ android: { versionCode: 169, permissions: [] } }));
  assert.equal(findNative(['app.json'], read, none).length, 1);
});

test('a changed package counts when it has Android code or can no longer be looked at', () => {
  const before = lock({ 'node_modules/a': { version: '1.0.0' }, 'node_modules/js': { version: '1.0.0' }, 'node_modules/gone': { version: '1.0.0' }, 'node_modules/tool': { version: '1.0.0', dev: true } });
  const after = lock({ 'node_modules/a': { version: '1.0.1' }, 'node_modules/js': { version: '1.0.1' }, 'node_modules/tool': { version: '2.0.0', dev: true } });
  assert.deepEqual(changedPackages(before, after), ['node_modules/a', 'node_modules/js', 'node_modules/gone']);
  const native = { 'node_modules/a': true, 'node_modules/js': false, 'node_modules/gone': null };
  assert.deepEqual(findNative(['package-lock.json'], (rev) => (rev === 'base' ? before : after), (dir) => native[dir]).map((f) => f.path), ['node_modules/a', 'node_modules/gone']);
});

test('a package for one computer system does not count, it is never in the app', () => {
  const before = lock({ 'node_modules/fsevents': { version: '2.3.3', optional: true, os: ['darwin'] } });
  assert.deepEqual(changedPackages(before, lock({})), []);
});

test('the reason must say something', () => {
  assert.deepEqual(reasonsIn('fix: x\n\nNeeds-new-apk: silent install\nNeeds-new-apk:  \n'), ['silent install']);
});
