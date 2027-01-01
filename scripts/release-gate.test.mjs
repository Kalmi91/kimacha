// node --test: jest does not transform .mjs, like scripts/frozen-check.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { problemsOf, REQUIRED } from './release-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const run = (name, conclusion = 'success', status = 'completed') => ({ name, status, conclusion });
const green = REQUIRED.map((name) => run(name));
const but = (changed) => green.map((r) => (r.name === changed.name ? changed : r));

test('go when every required check is green, a skipped extra does not matter', () => {
  assert.deepEqual(problemsOf(green), []);
  assert.deepEqual(problemsOf([...green, run('coverage', 'skipped')]), []);
});

test('stop for each way a required check can be short of green', () => {
  const name = REQUIRED[0];
  assert.deepEqual(problemsOf(green.slice(1)), [`${name}: did not run on this commit`]);
  // a run cut off by its time limit is "cancelled", as on main on 2026-12-24
  for (const c of ['failure', 'cancelled', 'timed_out', 'skipped', 'neutral']) assert.deepEqual(problemsOf(but(run(name, c))), [`${name}: ${c}`]);
  assert.deepEqual(problemsOf(but(run(name, null, 'in_progress'))), [`${name}: still running`]);
});

test('stop for a red check that is not on the list', () => {
  assert.deepEqual(problemsOf([...green, run('coverage', 'failure')]), ['coverage: failure']);
});

test('every required name is a job that runs on each push to main', () => {
  const workflows = fs.readdirSync(path.join(ROOT, '.github/workflows')).map((f) => read(`.github/workflows/${f}`));
  for (const name of REQUIRED) {
    const wf = workflows.find((s) => s.split('\n').some((l) => l.trim() === `name: ${name}`));
    assert.ok(wf, `no job is called "${name}"`);
    // paths may narrow the pull requests (emulator.yml), never the pushes to main
    const push = /\n  push:\n((?: {4}.*\n)+)/.exec(wf)?.[1] ?? '';
    assert.match(push, /branches: \[main\]/);
    assert.doesNotMatch(push, /paths/, `${name} would be missing on some commits`);
  }
});

test('the web deploy passes the gate and the release check before it goes out, and is checked live after', () => {
  const { deploy } = JSON.parse(read('cloud/package.json')).scripts;
  const steps = ['release-gate.mjs', 'build:web', 'skew-check.mjs', 'release-check.mjs', 'wrangler deploy', 'check:live'].map((s) => deploy.indexOf(s));
  assert.ok(steps.every((at, i) => at >= 0 && (i === 0 || at > steps[i - 1])), deploy);
  assert.doesNotMatch(deploy, /\|\||;/);
});
