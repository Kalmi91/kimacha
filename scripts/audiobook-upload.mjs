// Sends the audiobook parts that scripts/audiobook-parts.mjs made to the R2 bucket. It asks Cloudflare first how full the whole account
// is and sends nothing when the limit would be passed or the answer cannot be read.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { BUCKET, bucketSizes, putFile, wranglerReady } from './lib/r2.mjs';

const require = createRequire(import.meta.url);
const { LIMIT_BYTES, plan, bytesAfter } = require('./lib/bookUpload.cjs');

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

async function main() {
  const { values } = parseArgs({ options: { parts: { type: 'string' }, send: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help || !values.parts) return console.log(HELP);
  const folder = resolve(values.parts);
  const catalogueFile = join(folder, 'catalogue.json');
  if (!existsSync(catalogueFile)) fail(`no catalogue.json in ${folder}`);
  if (!wranglerReady()) fail('wrangler is not installed: cd cloud && npm ci');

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

  const { reported, otherBuckets } = await bucketSizes();
  const after = bytesAfter({ otherBuckets, reported, sent, missing });
  const gb = (bytes) => `${(bytes / 1e9).toFixed(2)} GB`;
  console.log(`${missing.length} of ${files.length} parts to send. R2 afterwards: ${gb(after)} of ${gb(LIMIT_BYTES)} allowed (10 GB are free).`);
  if (after > LIMIT_BYTES) fail('STOPPED: that is above the limit. Nothing was sent.');
  if (!values.send) return console.log('Nothing was sent (add --send).');

  for (const [i, file] of missing.entries()) {
    await putFile(file.key, file.path, 'audio/mpeg');
    sent[file.key] = { bytes: file.bytes, sha256: file.sha256 };
    writeFileSync(`${notebook}.tmp`, JSON.stringify(sent, null, 1));
    renameSync(`${notebook}.tmp`, notebook);
    console.log(`${i + 1}/${missing.length} ${file.key}`);
  }
  await putFile('catalogue.json', catalogueFile, 'application/json');
  console.log(`Done. ${files.length} parts and the catalogue are in ${BUCKET}.`);
}

main().catch((e) => fail(e.message));
