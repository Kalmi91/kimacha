// Sends the audiobook parts that scripts/audiobook-parts.mjs made to the R2 bucket. It asks Cloudflare first how full the whole account
// is and sends nothing when the limit would be passed or the answer cannot be read.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);
const { LIMIT_BYTES, sizeInBytes, bucketNames, plan, bytesAfter } = require('./lib/bookUpload.cjs');

const BUCKET = 'kimacha-audiobooks';
const HELP = `Sends the cut audiobooks to Cloudflare R2.

  node scripts/audiobook-upload.mjs --parts "D:\\kimacha-books"          shows what would be sent and how full R2 would be
  node scripts/audiobook-upload.mjs --parts "D:\\kimacha-books" --send   sends it

Needs a wrangler that is signed in (cd cloud && npm ci && npx wrangler login).
It never lets the account go above ${LIMIT_BYTES / 1e9} GB (10 GB are free). The catalogue goes last, so the app never lists a missing part.
It may be stopped and started again.`;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const cloud = resolve(dirname(fileURLToPath(import.meta.url)), '../cloud');
const wranglerJs = process.env.WRANGLER_JS ?? join(cloud, 'node_modules/wrangler/bin/wrangler.js');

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

async function main() {
  const { values } = parseArgs({ options: { parts: { type: 'string' }, send: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help || !values.parts) return console.log(HELP);
  const folder = resolve(values.parts);
  const catalogueFile = join(folder, 'catalogue.json');
  if (!existsSync(catalogueFile)) fail(`no catalogue.json in ${folder}`);
  if (!existsSync(wranglerJs)) fail('wrangler is not installed: cd cloud && npm ci');

  const catalogue = JSON.parse(readFileSync(catalogueFile, 'utf8'));
  const files = catalogue.books.flatMap((book) => book.parts).map((part) => {
    const path = join(folder, part.file);
    const sha256 = existsSync(path) && statSync(path).size === part.bytes ? createHash('sha256').update(readFileSync(path)).digest('hex') : null;
    if (sha256 !== part.sha256) fail(`${part.file} is not the file of the catalogue: cut the book again`);
    return { key: part.file, path, bytes: part.bytes, sha256 };
  });

  const notebook = join(folder, '.work', 'sent.json');
  const sent = existsSync(notebook) ? JSON.parse(readFileSync(notebook, 'utf8')) : {};
  const { changed, missing } = plan(files, sent);
  if (changed.length > 0) fail(`${changed.length} part(s) are on the internet with another content (${changed[0].key}, …): give the book a new --id`);

  const names = bucketNames(await wrangler(['r2', 'bucket', 'list']));
  if (!names.includes(BUCKET)) fail(`the bucket ${BUCKET} is not in the list of this account`);
  let otherBuckets = 0;
  for (const name of names) if (name !== BUCKET) otherBuckets += await bucketBytes(name);
  const after = bytesAfter({ otherBuckets, reported: await bucketBytes(BUCKET), sent, missing });
  const gb = (bytes) => `${(bytes / 1e9).toFixed(2)} GB`;
  console.log(`${missing.length} of ${files.length} parts to send. R2 afterwards: ${gb(after)} of ${gb(LIMIT_BYTES)} allowed (10 GB are free).`);
  if (after > LIMIT_BYTES) fail('STOPPED: that is above the limit. Nothing was sent.');
  if (!values.send) return console.log('Nothing was sent (add --send).');

  const put = (key, path, type) => wrangler(['r2', 'object', 'put', `${BUCKET}/${key}`, '--file', path, '--content-type', type, '--storage-class', 'Standard', '--remote']);
  for (const [i, file] of missing.entries()) {
    await put(file.key, file.path, 'audio/mpeg');
    sent[file.key] = { bytes: file.bytes, sha256: file.sha256 };
    writeFileSync(`${notebook}.tmp`, JSON.stringify(sent, null, 1));
    renameSync(`${notebook}.tmp`, notebook);
    console.log(`${i + 1}/${missing.length} ${file.key}`);
  }
  await put('catalogue.json', catalogueFile, 'application/json');
  console.log(`Done. ${files.length} parts and the catalogue are in ${BUCKET}.`);
}

main().catch((e) => fail(e.message));
