/**
 * web-size-check.mjs, would Cloudflare take this web export? A static file may have at most 25 MiB and a site 20,000 files. The entry
 * bundle is close to the first limit (found out at the deploy twice, PR 503 and 504).
 *
 *   node scripts/web-size-check.mjs <dist>
 *
 * Exit: 0 it fits, 1 it does not, 2 the check itself could not run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIB = 1024 * 1024;
export const MAX_FILE = 25 * MIB;
/** 20,000, less the recorded voices that come on top on the PC (scripts/web-audio-copy.mjs, 6,400 files on 2026-12-31) and some room. */
export const MAX_FILES = 13_000;

/** What does not fit, empty = all of it does. `files`: [{ name, size }]. */
export function tooMuch(files) {
  const problems = files.filter((f) => f.size > MAX_FILE).map((f) => `${f.name}: ${(f.size / MIB).toFixed(2)} MiB, at most 25 is allowed: move data into /content/ files (data/wordDifferences/index.web.ts)`);
  if (files.length > MAX_FILES) problems.push(`${files.length} files, at most ${MAX_FILES} are allowed without the recordings`);
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'dist';
  if (!fs.existsSync(dist)) {
    console.error(`web-size-check: no ${dist}`);
    process.exit(2);
  }
  const files = fs.readdirSync(dist, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => ({ name: e.name, size: fs.statSync(path.join(e.parentPath, e.name)).size }));
  const largest = files.reduce((a, b) => (b.size > a.size ? b : a), { name: '-', size: 0 });
  console.log(`${files.length} files, the largest is ${largest.name}: ${(largest.size / MIB).toFixed(2)} of 25 MiB`);
  const problems = tooMuch(files);
  if (problems.length) {
    console.log(problems.join('\n'));
    process.exit(1);
  }
}
