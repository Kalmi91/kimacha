// The pure part of scripts/audiobook-upload.mjs: how full the bucket may get, and what is to be sent. No network, no files.

const GB = 1e9;
/** R2 is free up to 10 GB for the whole account. The upload stops well before. */
const LIMIT_BYTES = 8 * GB;

const UNITS = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };

/** "1.23 MB" of `wrangler r2 bucket info --json` in bytes, rounded up; null when it is not a size. */
function sizeInBytes(text) {
  const match = /^([\d.,]+)\s*([A-Za-z]+)$/.exec(String(text ?? '').trim());
  const value = match ? Number(match[1].replace(/,/g, '')) : NaN;
  if (!Number.isFinite(value) || !(match[2] in UNITS)) return null;
  // the tool rounds: count half of the last digit on top
  const digits = (match[1].split('.')[1] ?? '').length;
  return Math.ceil((value + (match[2] === 'B' ? 0 : 0.5 / 10 ** digits)) * UNITS[match[2]]);
}

/** The names in the text of `wrangler r2 bucket list`. */
const bucketNames = (text) => [...String(text).matchAll(/^name:\s+(\S+)\s*$/gm)].map((match) => match[1]);

/**
 * What to send. `files`: [{ key, bytes, sha256 }] of the catalogue, `sent`: { key: { bytes, sha256 } } of earlier runs.
 * A part that is on the internet never changes: phones know it by its size and the cache keeps it for a month.
 */
function plan(files, sent) {
  const changed = files.filter((file) => sent[file.key] && sent[file.key].sha256 !== file.sha256);
  return { changed, missing: files.filter((file) => !sent[file.key]) };
}

/**
 * Bytes in the account after the upload, counted so that a mistake is on the safe side: Cloudflare's own number comes late, so for
 * this bucket the larger one of it and the notebook counts.
 */
function bytesAfter({ otherBuckets, reported, sent, missing }) {
  const sum = (list) => list.reduce((total, file) => total + file.bytes, 0);
  return otherBuckets + Math.max(reported, sum(Object.values(sent))) + sum(missing);
}

module.exports = { LIMIT_BYTES, sizeInBytes, bucketNames, plan, bytesAfter };
