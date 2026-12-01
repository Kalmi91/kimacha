// Append-only check for frozen files (*.frozen.test.ts, *.frozen.test.tsx, *.frozen.jsonl).
// Base -> working tree: a frozen file that exists at the base may only grow. An edited or deleted line, a deleted or
// renamed file is a violation, unless a commit in base..HEAD carries the line `Frozen-change: <path>` for that path.
// Exit codes: 0 clean, 1 violations, 2 usage or git error. Base: $FROZEN_BASE or origin/main.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const FROZEN_RE = /\.frozen\.(test\.tsx?|jsonl)$/;
export const isFrozen = (p) => FROZEN_RE.test(p) && !p.split('/').includes('node_modules');

/** Parses `git diff --name-status -M`: [{ status: 'M'|'A'|'D'|'R', path, newPath? }]. */
export function parseNameStatus(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const code = parts[0][0];
    if (code === 'R' || code === 'C') out.push({ status: code, path: parts[1], newPath: parts[2] });
    else out.push({ status: code, path: parts[1] });
  }
  return out;
}

/** Parses `git diff -U0` of one file: the removed lines, without the leading "-". */
export function parseDeletedLines(diffText) {
  const out = [];
  let inHunk = false;
  let removed = []; // { text, noEol } of the current hunk
  let added = new Set();
  const flush = () => {
    // A last line without a newline that is only re-added with its newline (a line appended after it) is not removed.
    for (const r of removed) if (!(r.noEol && added.has(r.text))) out.push(r.text);
    removed = [];
    added = new Set();
  };
  for (const line of diffText.split('\n')) {
    if (line.startsWith('@@')) {
      flush();
      inHunk = true;
    } else if (!inHunk) continue;
    else if (line.startsWith('\\')) {
      if (removed.length > 0 && !removed[removed.length - 1].seenAdd) removed[removed.length - 1].noEol = true;
    } else if (line.startsWith('-')) removed.push({ text: line.slice(1), noEol: false, seenAdd: false });
    else if (line.startsWith('+')) {
      added.add(line.slice(1));
      if (removed.length > 0) removed[removed.length - 1].seenAdd = true;
    }
  }
  flush();
  return out;
}

/** Paths named by `Frozen-change: <path>` lines in commit messages. */
export function parseWaivers(logText) {
  const out = new Set();
  for (const line of logText.split('\n')) {
    const m = /^Frozen-change: (.+?)\s*$/.exec(line.replace(/\r$/, ''));
    if (m) out.add(m[1]);
  }
  return out;
}

/**
 * entries: parseNameStatus output; deleted: (path) => string[] removed lines of a modified file;
 * waived: Set of paths. Returns [{ path, kind, deleted: string[] }].
 */
export function findViolations(entries, deleted, waived) {
  const out = [];
  for (const e of entries) {
    if (!isFrozen(e.path) || waived.has(e.path)) continue;
    if (e.status === 'D') out.push({ path: e.path, kind: 'deleted file', deleted: [] });
    else if (e.status === 'R') out.push({ path: e.path, kind: `renamed to ${e.newPath}`, deleted: [] });
    else if (e.status === 'T') out.push({ path: e.path, kind: 'type changed', deleted: [] });
    else if (e.status === 'M') {
      const lines = deleted(e.path);
      if (lines.length > 0) out.push({ path: e.path, kind: 'edited or deleted lines', deleted: lines });
    }
  }
  return out;
}

export const APPROVAL_TEXT =
  'Only the maintainer can approve changing a frozen expectation. After his yes, add the trailer "Frozen-change: <path>" to the commit and quote the approval in the PR body.';

export function formatViolations(violations) {
  const out = [];
  for (const v of violations) {
    out.push(`FROZEN ${v.path}: ${v.kind}, ${v.deleted.length} deleted line(s)`);
    for (const l of v.deleted.slice(0, 3)) out.push(`  - ${l.length > 120 ? l.slice(0, 120) : l}`);
  }
  out.push(APPROVAL_TEXT);
  return out.join('\n');
}

function git(args) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

export function main() {
  const baseRef = process.env.FROZEN_BASE ?? 'origin/main';
  let base;
  try {
    base = git(['merge-base', 'HEAD', baseRef]).trim();
  } catch {
    const remote = baseRef.includes('/') ? baseRef.split('/')[0] : 'origin';
    const branch = baseRef.includes('/') ? baseRef.split('/').slice(1).join('/') : baseRef;
    console.error(`frozen-check: cannot find the base "${baseRef}". Run: git fetch ${remote} ${branch}`);
    return 2;
  }
  try {
    const entries = parseNameStatus(git(['diff', '--name-status', '-M', base]));
    const waived = parseWaivers(git(['log', `${base}..HEAD`, '--format=%B']));
    const deleted = (p) => parseDeletedLines(git(['diff', '-U0', '--no-renames', base, '--', p]));
    const violations = findViolations(entries, deleted, waived);
    if (violations.length === 0) return 0;
    console.error(formatViolations(violations));
    return 1;
  } catch (e) {
    console.error(`frozen-check: git failed: ${String(e.message).slice(0, 200)}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
