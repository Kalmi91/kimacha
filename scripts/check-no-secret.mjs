// Fails when any file carries Anthropic-key-like text. Prints paths and counts, never the matched text.
// No argument: every tracked file (git ls-files). A folder argument: that folder, recursively.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PATTERN = /sk-ant-[A-Za-z0-9_-]{20,}/g;
const MAX_BYTES = 200 * 1024 * 1024;

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const arg = process.argv[2];
const files = arg
  ? walk(arg, [])
  : execSync('git ls-files', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean);

let bad = 0;
for (const f of files) {
  let st;
  try {
    st = statSync(f);
  } catch {
    continue;
  }
  if (!st.isFile() || st.size >= MAX_BYTES) continue;
  const hits = readFileSync(f, 'latin1').match(PATTERN);
  if (hits) {
    bad++;
    console.log(`${f}: ${hits.length}`);
  }
}
console.log(bad ? `check-no-secret: ${bad} file(s) with key-like text` : 'check-no-secret: 0');
process.exit(bad ? 1 : 0);
