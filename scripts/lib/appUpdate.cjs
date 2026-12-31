// The pure part of scripts/app-update.mjs: what an update is made of, what is to be sent, what may go. No network.
//
// The notebook (app/index.json in the bucket):
//   files   { key: bytes }                      everything of the updates that is in the bucket
//   apks    { <build>: { fingerprint, env, present: [md5, …] } }
//           `present`: the assets a phone with this APK surely has, so they are never sent
//   unsent  [key, …]                            only after a run that broke off: these may be missing or half there
//   updates { <build>: [{ id, files: [key, …] }, …] }   the last ones, newest first
const { createHash, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { basename, join } = require('node:path');
const { brotliCompressSync, constants, inflateRawSync } = require('node:zlib');

/** How many JS updates of an APK keep their files: a phone may be in the middle of loading the one before. */
const KEEP = 2;

const emptyNotebook = () => ({ files: {}, apks: {}, updates: {} });
const sha256 = (data, form = 'hex') => createHash('sha256').update(data).digest(form);

/** One file of a zip (an APK) held in memory. */
function readZipEntry(zip, name) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('not an APK');
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const nameLength = zip.readUInt16LE(at + 28);
    if (zip.toString('utf8', at + 46, at + 46 + nameLength) === name) {
      const local = zip.readUInt32LE(at + 42);
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      return zip.readUInt16LE(at + 10) === 0 ? data : inflateRawSync(data);
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`no ${name} in the APK`);
}

/** The pieces of an APK: [{ start, bytes }]. */
function cut(bytes, size) {
  const pieces = [];
  for (let start = 0; start < bytes; start += size) pieces.push({ start, bytes: Math.min(size, bytes - start) });
  return pieces;
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json' };

/**
 * The manifest of a JS update (https://docs.expo.dev/technical-specs/expo-updates-1/).
 * `launch` and `assets`: { md5, sha256 (hex), ext }; the md5 is the name expo-updates knows an asset by.
 */
function manifestOf({ runtime, launch, assets, expoClient, baseUrl, now = new Date(), id = randomUUID() }) {
  const asset = ({ md5, sha256: hash, ext }) => ({
    key: md5,
    contentType: TYPES[ext] ?? 'application/octet-stream',
    fileExtension: `.${ext}`,
    hash: Buffer.from(hash, 'hex').toString('base64url'),
    url: `${baseUrl}/file/${hash}`,
  });
  return {
    id,
    createdAt: now.toISOString(),
    runtimeVersion: runtime,
    launchAsset: { ...asset(launch), contentType: 'application/javascript', fileExtension: '.bundle' },
    assets: assets.map(asset),
    metadata: {},
    extra: { expoClient },
  };
}

/** The assets a phone may lack: those that were not in the APK, or that an update since then went without (the phone may have dropped them). */
const assetsToSend = (assets, present) => {
  const has = new Set(present);
  return assets.filter((asset) => !has.has(asset.md5));
};

const small = (data) => brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: data.length } });

/**
 * A JS update out of `out`, the folder of `expo export`: its manifest and the files the bucket needs for it.
 * scripts/emulator/check.mjs packs with this too, so the emulator gets the same update as a phone.
 */
function packJs({ out, runtime, expoClient, baseUrl, present }) {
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
  const manifest = manifestOf({ runtime, launch, assets, expoClient, baseUrl });

  const compressed = small(code);
  const packedManifest = small(Buffer.from(JSON.stringify(manifest)));
  const files = [
    { key: `app/file/${launch.sha256}`, bytes: compressed.length, data: compressed, type: 'application/javascript', encoding: 'br' },
    ...assetsToSend(assets, present).map(({ path, bytes, sha256: hash }) => ({ key: `app/file/${hash}`, bytes, path, type: 'application/octet-stream' })),
    { key: `app/js/${manifest.id}/manifest.json`, bytes: packedManifest.length, data: packedManifest, type: 'application/expo+json', encoding: 'br' },
  ];
  return { manifest, assets, files, codeBytes: compressed.length };
}

/** Enters a JS update into the notebook. `files`: all keys it needs in the bucket, `assets`: all its assets. */
function enterUpdate(notebook, runtime, { id, files, assets }) {
  const has = new Set(assets.map((asset) => asset.md5));
  const apk = notebook.apks[runtime];
  return {
    ...notebook,
    apks: { ...notebook.apks, [runtime]: { ...apk, present: apk.present.filter((md5) => has.has(md5)) } },
    updates: { ...notebook.updates, [runtime]: [{ id, files }, ...(notebook.updates[runtime] ?? [])].slice(0, KEEP) },
  };
}

/** What nothing needs any more: pieces of older APKs, files of older updates. */
function unused(notebook) {
  const newest = Math.max(...Object.keys(notebook.apks).map(Number));
  const needed = new Set(Object.values(notebook.updates).flat().flatMap((update) => update.files));
  return Object.keys(notebook.files).filter((key) => !needed.has(key) && !key.startsWith(`app/apk/${newest}/`));
}

/** Why this checkout cannot go to phones with the APK `apk` as a JS update; empty = it can. */
function whyNotJs(apk, { fingerprint, env }) {
  const why = [];
  if (apk.fingerprint !== fingerprint) why.push('the native part changed since that APK: build a new APK and publish it (apk)');
  const lost = apk.env.filter((name) => !env.includes(name));
  const extra = env.filter((name) => !apk.env.includes(name));
  if (lost.length) why.push(`that APK was built with ${lost.join(', ')}: set it here too, or the update takes the feature away`);
  if (extra.length) why.push(`that APK was built without ${extra.join(', ')}`);
  return why;
}

module.exports = { emptyNotebook, sha256, readZipEntry, cut, manifestOf, assetsToSend, packJs, enterUpdate, unused, whyNotJs };
