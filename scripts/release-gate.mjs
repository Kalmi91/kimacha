#!/usr/bin/env node
/**
 * release-gate.mjs, may this checkout go out? The first step of the web deploy (cloud/package.json); run it by hand before an
 * APK or a bundle is handed out.
 *
 * Yes only when all of these hold:
 *   - nothing is changed locally: what is built is what was tested
 *   - the commit is on origin/main
 *   - every check in REQUIRED ran on exactly this commit and is green, and no other check of the commit is red or still running
 * There is no switch to skip it. A bad release is taken back with `npx wrangler rollback`, which does not come through here.
 *
 *   node scripts/release-gate.mjs
 *
 * Exit: 0 go, 1 stop, 2 the check itself could not run (no network, GitHub does not answer).
 * GITHUB_TOKEN is optional: the repository is public.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'Kalmi91/kimacha';

/** The jobs a release needs, by the name GitHub shows (.github/workflows; scripts/release-gate.test.mjs keeps them in step). */
export const REQUIRED = ['Typecheck, lint, data and tests', 'Repository hygiene', 'JS bundle', 'Release check', 'UI overlap', 'Skew check', 'Web keyboard', 'Emulator check', 'gitleaks', 'Analyze (javascript-typescript)'];

/** What stops the release, from the check runs of the commit (GitHub's `check_runs`, the latest of each); empty = go. */
export function problemsOf(checkRuns, required = REQUIRED) {
  const problems = required.filter((name) => !checkRuns.some((r) => r.name === name)).map((name) => `${name}: did not run on this commit`);
  for (const r of checkRuns) {
    if (r.status !== 'completed') problems.push(`${r.name}: still running`);
    // a skipped job proves nothing, so it does not do for a required one
    else if (r.conclusion !== 'success' && (required.includes(r.name) || !['neutral', 'skipped'].includes(r.conclusion))) problems.push(`${r.name}: ${r.conclusion}`);
  }
  return problems;
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

async function checkRunsOf(sha) {
  const runs = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/commits/${sha}/check-runs?filter=latest&per_page=100&page=${page}`, {
      headers: { Accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const body = await res.json();
    runs.push(...body.check_runs);
    if (body.check_runs.length === 0 || runs.length >= body.total_count) return runs;
  }
}

/** Stops the process unless this checkout may go out. */
export async function releaseGate() {
  let problems = [];
  let sha = '';
  try {
    git('fetch', '--quiet', 'origin', 'main');
    sha = git('rev-parse', 'HEAD');
    if (git('status', '--porcelain')) problems.push('there are local changes: build from a clean checkout');
    if (git('merge-base', 'HEAD', 'origin/main') !== sha) problems.push('this commit is not on origin/main');
    const behind = Number(git('rev-list', '--count', 'HEAD..origin/main'));
    if (behind > 0) console.log(`release gate: note, origin/main is ${behind} commit(s) ahead of this one`);
    problems = problems.concat(problemsOf(await checkRunsOf(sha)));
  } catch (e) {
    console.error(`release gate: CANNOT CHECK, so no release: ${e.message}`);
    process.exit(2);
  }
  if (problems.length) {
    console.log(`release gate: STOP, ${sha.slice(0, 8)} must not go out\n${problems.map((p) => `  ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`release gate: go, every check of ${sha.slice(0, 8)} is green`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await releaseGate();
