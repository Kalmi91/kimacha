#!/usr/bin/env node
// The app that the emulator check installs: a real release build (R8, the update code, the looks' pictures), made to be tested.
//
//   node scripts/emulator/build.mjs apk <out.apk> [--root <checkout>] [--code <versionCode>]
//   node scripts/emulator/build.mjs js  <out dir> [--root <checkout>]
//
// It changes the checkout it builds from, so run it on a throwaway one (CI):
//   - the updates come from the machine that runs the check (scripts/emulator/update-server.mjs), not from app.kimacha.com
//   - plain http to that machine is allowed
//   - --code: its own build number, so that it installs over an older app
// The repository is public. No secret goes in: the update key below is a dummy that no server knows, and a run that has any other
// EXPO_PUBLIC_* variable set stops, because Metro would write its value into the app.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const TEST_KEY = 'emulator-check-dummy-key-not-a-secret';
export const PORT = 8787;
const LIVE = 'https://app.kimacha.com/updates';
const TEST = `http://10.0.2.2:${PORT}/updates`; // 10.0.2.2 = the machine the emulator runs on

/** `text` with every `from` replaced; a missing one is an error, or the check would silently talk to the live server. */
export function swap(text, from, to, where) {
  if (!text.includes(from)) throw new Error(`${where}: "${from}" is not there any more, change scripts/emulator/build.mjs with it`);
  return text.replaceAll(from, to);
}

function edit(root, file, change) {
  const at = path.join(root, file);
  fs.writeFileSync(at, change(fs.readFileSync(at, 'utf8')));
}

function prepare(root, code) {
  for (const file of ['plugins/withSelfUpdate.js', 'lib/selfUpdate.ts']) edit(root, file, (text) => swap(text, LIVE, TEST, file));
  // the counts of lib/steps.ts must not reach the live server; an older checkout has no such file
  const steps = 'lib/steps.ts';
  if (fs.existsSync(path.join(root, steps))) edit(root, steps, (text) => swap(text, "(Platform.OS === 'web' ? '' : NATIVE_BASE_URL) + '/api/steps'", "'http://10.0.2.2:9/steps'", steps));
  if (code) edit(root, 'app.json', (text) => text.replace(/"versionCode": \d+/, `"versionCode": ${code}`));
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { root: { type: 'string', default: '.' }, code: { type: 'string' } } });
  const [what, out] = positionals;
  if (!['apk', 'js'].includes(what) || !out) throw new Error('usage: build.mjs apk|js <out> [--root <checkout>] [--code <n>]');
  const foreign = Object.keys(process.env).filter((name) => name.startsWith('EXPO_PUBLIC_'));
  if (foreign.length) throw new Error(`${foreign.join(', ')} is set: its value would be readable in a public build`);
  const root = path.resolve(values.root);
  const target = path.resolve(out);
  const run = (command, args, cwd = root) =>
    execFileSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, CI: '1', EXPO_PUBLIC_KIMACHA_UPDATE_KEY: TEST_KEY } });

  prepare(root, values.code);
  if (what === 'js') {
    run('npx', ['expo', 'export', '--platform', 'android', '--clear', '--output-dir', target]);
    return;
  }
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', '--clean']);
  edit(root, 'android/app/src/main/AndroidManifest.xml', (text) => swap(text, '<application ', '<application android:usesCleartextTraffic="true" ', 'AndroidManifest.xml'));
  // only the emulator's own processor type: a quarter of the native work
  run('./gradlew', [':app:assembleRelease', '--no-daemon', '-PreactNativeArchitectures=x86_64', '-Dorg.gradle.jvmargs=-Xmx6g -XX:MaxMetaspaceSize=1g'], path.join(root, 'android'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, 'android/app/build/outputs/apk/release/app-release.apk'), target);
  console.log(`${target}: ${(fs.statSync(target).size / 1e6).toFixed(0)} MB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
