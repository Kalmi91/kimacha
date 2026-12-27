#!/usr/bin/env node
// Publishes an update of the sideload app (lib/selfUpdate.ts) to the R2 bucket; cloud/updates.ts serves it to the phones.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants } from 'node:zlib';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { bucketSizes, deleteFile, getFile, putFile, wranglerReady } from './lib/r2.mjs';
import { releaseGate } from './release-gate.mjs';

const require = createRequire(import.meta.url);
const { LIMIT_BYTES, bytesAfter } = require('./lib/bookUpload.cjs');
const { emptyNotebook, sha256, readZipEntry, cut, manifestOf, assetsToSend, enterUpdate, unused, whyNotJs } = require('./lib/appUpdate.cjs');
const { LOOKS } = require('../plugins/withWordArt.js');

const HELP = `Publishes an update of the sideload app. Without --send it only says what it would do.

  node scripts/app-update.mjs apk <file.apk> [--send]   a new APK, built from this commit; the phones offer it for installing
  node scripts/app-update.mjs js [--send]               the JS and the assets of this commit, for the phones with the newest APK
  node scripts/app-update.mjs back [--send]             the newest APK's phones go back to what is inside the APK

It needs a wrangler that is signed in (cd cloud && npm ci && npx wrangler login) and the EXPO_PUBLIC_* variables of the APK build,
EXPO_PUBLIC_KIMACHA_UPDATE_KEY among them. "apk" and "js" go through the release gate: a commit on main with every check green.
It never lets R2 go above ${LIMIT_BYTES / 1e9} GB (10 GB are free).`;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = 'https://app.kimacha.com/updates';
const NOTEBOOK = 'app/index.json';
const PIECE_BYTES = 40e6;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

const temp = mkdtempSync(join(tmpdir(), 'kimacha-update-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));
let temps = 0;
function tempFile(data) {
  const path = join(temp, String(temps++));
  writeFileSync(path, data);
  return path;
}

/** The notebook as it is in the bucket. */
let online = emptyNotebook();
async function readNotebook() {
  const path = join(temp, 'index.json');
  if (await getFile(NOTEBOOK, path)) online = JSON.parse(readFileSync(path, 'utf8'));
  return structuredClone(online);
}
const putJson = (key, value) => putFile(key, tempFile(JSON.stringify(value)), 'application/json');

/** The names of the variables Metro puts into the bundle: an update made without one of them would lose a feature. */
const envNames = () => Object.keys(process.env).filter((name) => name.startsWith('EXPO_PUBLIC_') && process.env[name]).sort();

/** Changes when the native part does; the version numbers alone do not count. The looks' word pictures lie in the APK, not in the bundle. */
async function nativeFingerprint() {
  const { createFingerprintAsync, SourceSkips } = createRequire(require.resolve('expo-updates/package.json'))('@expo/fingerprint');
  const { hash } = await createFingerprintAsync(ROOT, {
    platforms: ['android'],
    ignorePaths: ['android/**/*', 'ios/**/*'],
    extraSources: LOOKS.map((look) => ({ type: 'dir', filePath: `assets/word-art/${look}`, reasons: ['wordArt'] })),
    sourceSkips: SourceSkips.ExpoConfigVersions | SourceSkips.ExpoConfigRuntimeVersionIfString | SourceSkips.PackageJsonScriptsAll | SourceSkips.GitIgnore,
  });
  return hash;
}

/** Sends `files` ([{ key, bytes, path or data, type, encoding }]), then `last`, which makes the phones see them; then clears what nothing needs. */
async function publish(notebook, files, last, send) {
  const { unsent = [], ...known } = notebook;
  const missing = files.filter((file) => !(file.key in known.files) || unsent.includes(file.key));
  const { reported, otherBuckets } = await bucketSizes();
  const sent = Object.fromEntries(Object.entries(known.files).map(([key, bytes]) => [key, { bytes }]));
  const after = bytesAfter({ otherBuckets, reported, sent, missing });
  console.log(`${missing.length} file(s) to send, ${mb(missing.reduce((sum, file) => sum + file.bytes, 0))}. R2 at most: ${mb(after)} of ${mb(LIMIT_BYTES)} allowed.`);
  if (after > LIMIT_BYTES) fail('STOPPED: that is above the limit. Nothing was sent.');
  if (!send) return console.log('Nothing was sent (add --send).');

  // written down first: a run that breaks off leaves no file nobody knows of, and the next run sends them all again
  const next = { ...known, files: { ...known.files } };
  for (const file of missing) next.files[file.key] = file.bytes;
  await putJson(NOTEBOOK, { ...online, files: next.files, unsent: [...unsent, ...missing.map((file) => file.key)] });
  for (const [i, file] of missing.entries()) {
    await putFile(file.key, file.path ?? tempFile(file.data), file.type, file.encoding);
    console.log(`${i + 1}/${missing.length} ${file.key}`);
  }
  await putJson(last.key, last.value);
  await putJson(NOTEBOOK, next);
  console.log('Published.');

  const old = unused(next);
  for (const key of old) {
    await deleteFile(key);
    delete next.files[key];
  }
  if (old.length) await putJson(NOTEBOOK, next);
  console.log(`${old.length} old file(s) deleted.`);
}

async function apk(notebook, file, send) {
  if (!file || !existsSync(file)) fail(`no such APK: ${file}`);
  const zip = readFileSync(file);
  const { version, android, updates } = JSON.parse(readZipEntry(zip, 'assets/app.config').toString('utf8'));
  const here = require('../app.json').expo;
  if (android.versionCode !== here.android.versionCode || version !== here.version) fail(`the APK is ${version} (${android.versionCode}), this commit is ${here.version} (${here.android.versionCode})`);
  const bundle = readZipEntry(zip, 'assets/index.android.bundle');
  if (!bundle.includes(process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY) || updates?.enabled !== true) fail('this APK cannot update itself: prebuild and build it with EXPO_PUBLIC_KIMACHA_UPDATE_KEY');
  const newest = Math.max(0, ...Object.keys(notebook.apks).map(Number));
  if (android.versionCode <= newest) fail(`${newest} is out already: raise the versionCode`);

  const parts = cut(zip.length, PIECE_BYTES).map(({ start, bytes }) => zip.subarray(start, start + bytes));
  const { id, assets } = JSON.parse(readZipEntry(zip, 'assets/app.manifest').toString('utf8'));
  // a phone that knows the id from an older APK ties it to that build, and the new app does not find its own update
  if (Object.values(notebook.apks).some((other) => other.id === id)) fail('this APK has the update id of an older one: build it again from a clean android/ folder');
  const present = assets.map((asset) => asset.packagerHash);
  notebook.apks[android.versionCode] = { id, fingerprint: await nativeFingerprint(), env: envNames(), present };
  console.log(`APK ${version} (${android.versionCode}), ${mb(zip.length)}`);
  await publish(
    notebook,
    parts.map((data, i) => ({ key: `app/apk/${android.versionCode}/${i}`, bytes: data.length, data, type: 'application/octet-stream' })),
    { key: 'app/native.json', value: { versionCode: android.versionCode, version, parts: parts.map((data) => ({ bytes: data.length, sha256: sha256(data) })) } },
    send,
  );
}

async function js(notebook, runtime, send) {
  const why = whyNotJs(notebook.apks[runtime], { fingerprint: await nativeFingerprint(), env: envNames() });
  if (why.length) fail(`STOPPED: this cannot go to the phones with build ${runtime}:\n${why.map((line) => `  ${line}`).join('\n')}`);

  const out = join(temp, 'export');
  const expo = [join(ROOT, 'node_modules/expo/bin/cli')];
  // --clear: Metro does not key its cache on the EXPO_PUBLIC_* variables
  execFileSync(process.execPath, ['-r', join(ROOT, 'scripts/limit-open-files.cjs'), ...expo, 'export', '--platform', 'android', '--clear', '--output-dir', out], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const expoClient = JSON.parse(execFileSync(process.execPath, [...expo, 'config', '--type', 'public', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }));
  const { bundle, assets: exported } = JSON.parse(readFileSync(join(out, 'metadata.json'), 'utf8')).fileMetadata.android;

  const code = readFileSync(join(out, bundle));
  const seen = new Set();
  const assets = exported
    .map(({ path, ext }) => ({ md5: basename(path), ext, path: join(out, path) }))
    .filter(({ md5 }) => !seen.has(md5) && seen.add(md5))
    .map((asset) => {
      const data = readFileSync(asset.path);
      return { ...asset, bytes: data.length, sha256: sha256(data) };
    });
  const launch = { md5: createHash('md5').update(code).digest('hex'), sha256: sha256(code), ext: 'bundle' };
  const manifest = manifestOf({ runtime, launch, assets, expoClient, baseUrl: BASE_URL });

  const small = (data) => brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });
  const compressed = small(code);
  const packedManifest = small(Buffer.from(JSON.stringify(manifest)));
  const files = [
    { key: `app/file/${launch.sha256}`, bytes: compressed.length, data: compressed, type: 'application/javascript', encoding: 'br' },
    ...assetsToSend(assets, notebook.apks[runtime].present).map(({ path, bytes, sha256: hash }) => ({ key: `app/file/${hash}`, bytes, path, type: 'application/octet-stream' })),
    { key: `app/js/${manifest.id}/manifest.json`, bytes: packedManifest.length, data: packedManifest, type: 'application/expo+json', encoding: 'br' },
  ];
  console.log(`JS update for build ${runtime}: ${mb(compressed.length)} of code, ${files.length - 2} new asset(s) of ${assets.length}`);
  await publish(
    enterUpdate(notebook, runtime, { id: manifest.id, files: files.map((file) => file.key), assets }),
    files,
    { key: `app/js/${runtime}.json`, value: { id: manifest.id, at: manifest.createdAt } },
    send,
  );
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { send: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h' } } });
  const [what, file] = positionals;
  if (values.help || !['apk', 'js', 'back'].includes(what)) return console.log(HELP);
  if (!process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY) fail('EXPO_PUBLIC_KIMACHA_UPDATE_KEY is not set');
  if (process.env.EXPO_PUBLIC_PLAY_STORE) fail('EXPO_PUBLIC_PLAY_STORE is set: that is the Play build, which does not update itself');
  if (!wranglerReady()) fail('wrangler is not installed: cd cloud && npm ci');
  if (what !== 'back') await releaseGate();

  const notebook = await readNotebook();
  if (what === 'apk') return apk(notebook, file, values.send);
  const runtime = Object.keys(notebook.apks).sort((a, b) => b - a)[0];
  if (!runtime) fail('no APK was published yet');
  if (what === 'js') return js(notebook, runtime, values.send);
  console.log(`The phones with build ${runtime} go back to what is inside the APK.`);
  return publish(notebook, [], { key: `app/js/${runtime}.json`, value: { id: null, at: new Date().toISOString() } }, values.send);
}

main().catch((e) => fail(e.message));
