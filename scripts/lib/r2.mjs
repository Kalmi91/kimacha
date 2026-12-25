// The app's R2 bucket through wrangler, for the scripts that fill it (audiobook-upload.mjs, app-update.mjs).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { sizeInBytes, bucketNames } = createRequire(import.meta.url)('./bookUpload.cjs');

export const BUCKET = 'kimacha-audiobooks';

const cloud = resolve(dirname(fileURLToPath(import.meta.url)), '../../cloud');
const wranglerJs = process.env.WRANGLER_JS ?? join(cloud, 'node_modules/wrangler/bin/wrangler.js');

export const wranglerReady = () => existsSync(wranglerJs);

// wrangler's own script with this node: no shell, so a space or an & in a folder's name is harmless
function wrangler(args) {
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, [wranglerJs, ...args], { cwd: cloud, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let all = '';
    child.stdout.on('data', (data) => { out += data; all += data; });
    child.stderr.on('data', (data) => { all += data; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? done(out) : reject(new Error(`wrangler ${args.slice(0, 3).join(' ')} failed:\n${all.slice(-800)}`))));
  });
}

async function bucketBytes(name) {
  const out = await wrangler(['r2', 'bucket', 'info', name, '--json']);
  const bytes = sizeInBytes(JSON.parse(out.slice(out.indexOf('{'))).bucket_size);
  if (bytes === null) throw new Error(`cannot read the size of the bucket ${name}`);
  return bytes;
}

/** How full Cloudflare says the account is: this bucket, and all the others together. */
export async function bucketSizes() {
  const names = bucketNames(await wrangler(['r2', 'bucket', 'list']));
  if (!names.includes(BUCKET)) throw new Error(`the bucket ${BUCKET} is not in the list of this account`);
  let otherBuckets = 0;
  for (const name of names) if (name !== BUCKET) otherBuckets += await bucketBytes(name);
  return { reported: await bucketBytes(BUCKET), otherBuckets };
}

export const putFile = (key, path, type, encoding) =>
  wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, '--file', path, '--content-type', type, ...(encoding ? ['--content-encoding', encoding] : []), '--storage-class', 'Standard', '--remote']);

/** False when there is no such object; any other failure throws. */
export async function getFile(key, path) {
  try {
    await wrangler(['r2', 'object', 'get', `${BUCKET}/${key}`, '--file', path, '--remote']);
    return true;
  } catch (e) {
    if (/specified key does not exist/i.test(e.message)) return false;
    throw e;
  }
}

export const deleteFile = (key) => wrangler(['r2', 'object', 'delete', `${BUCKET}/${key}`, '--remote']);
