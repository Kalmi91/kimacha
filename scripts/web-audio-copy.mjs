#!/usr/bin/env node
/**
 * web-audio-copy.mjs, puts the recorded web voices (built by scripts/web-audio.py) into the Expo web export:
 *   node scripts/web-audio-copy.mjs copy <dist>
 *     copies <store>/out/audio to <dist>/audio when it has a manifest.json (store = env KIMACHA_WEB_AUDIO_DIR,
 *     default <repo root>/../_work/web-audio); without one the site speaks with browser voices.
 *   node scripts/web-audio-copy.mjs guard <dist> <site url>
 *     stops a deploy (exit 1) that would remove the recorded voices the live site already has.
 */

import { cpSync, existsSync, readdirSync, rmSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join, dirname, resolve } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [mode, distArg, siteUrl] = process.argv.slice(2);
const dist = resolve(distArg ?? 'dist');

function walk(dir) {
  let count = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walk(p);
      count += sub.count;
      bytes += sub.bytes;
    } else {
      count += 1;
      bytes += statSync(p).size;
    }
  }
  return { count, bytes };
}

if (mode === 'copy') {
  const store = process.env.KIMACHA_WEB_AUDIO_DIR ?? join(root, '..', '_work', 'web-audio');
  const src = join(resolve(store), 'out', 'audio');
  if (existsSync(join(src, 'manifest.json'))) {
    rmSync(join(dist, 'audio'), { recursive: true, force: true });
    cpSync(src, join(dist, 'audio'), { recursive: true });
    const { count, bytes } = walk(join(dist, 'audio'));
    console.log(`web audio: copied ${count} files, ${(bytes / 1048576).toFixed(1)} MB to ${join(dist, 'audio')}`);
  } else {
    console.log(`web audio: no recorded voices in ${src}, this build has none and the site will speak with browser voices`);
  }
} else if (mode === 'guard') {
  if (existsSync(join(dist, 'audio', 'manifest.json'))) process.exit(0);
  if (process.env.KIMACHA_NO_WEB_AUDIO === '1') {
    console.log('web audio guard: KIMACHA_NO_WEB_AUDIO=1, deploying without recorded voices on purpose');
    process.exit(0);
  }
  let live = false;
  let body;
  try {
    const res = await fetch(`${String(siteUrl).replace(/\/+$/, '')}/audio/manifest.json`, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(20000),
    });
    body = await res.text();
  } catch (e) {
    console.error(
      `web audio guard: could not reach ${siteUrl} to see whether it has recorded voices (${e?.name ?? 'error'}).\n` +
        'Fix: try again when the site answers, or set KIMACHA_NO_WEB_AUDIO=1 to deploy without recorded voices on purpose.',
    );
    process.exit(1);
  }
  try {
    const json = JSON.parse(body);
    live = !!json && typeof json === 'object' && 'v' in json && 'voices' in json;
  } catch {
    live = false; // the app's own page: no manifest on the live site
  }
  if (live) {
    console.error(
      'web audio guard: the live site has recorded voices and this build would remove them.\n' +
        'Fix: set KIMACHA_WEB_AUDIO_DIR to the store with out/audio, or set KIMACHA_NO_WEB_AUDIO=1 to deploy without on purpose.',
    );
    process.exit(1);
  }
  console.log('web audio guard: the live site has no recorded voices, nothing to remove');
} else {
  console.error('usage: web-audio-copy.mjs copy <dist> | guard <dist> <site url>');
  process.exit(2);
}
