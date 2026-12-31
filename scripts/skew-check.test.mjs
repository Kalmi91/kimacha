// node --test: jest does not transform .mjs, like scripts/frozen-check.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { GITHUB_PARTS, proofName, provenOnGitHub } from './skew-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (head_sha, head_branch = 'main') => [{ workflow_run: { head_sha, head_branch } }];
// GitHub with these artifacts: name -> list
const github = (artifacts) => async (name) => artifacts[name] ?? [];
const all = (make, entry = 'abc') => Object.fromEntries(Array.from({ length: GITHUB_PARTS }, (_, i) => [proofName(entry, i + 1), make(i + 1)]));

test('the deploy takes over the result of GitHub only for the same commit, the same live bundle and every part', async () => {
  assert.equal(await provenOnGitHub('s1', 'abc', github(all(() => run('s1')))), true);
  assert.equal(await provenOnGitHub('s2', 'abc', github(all(() => run('s1')))), false, 'another commit');
  assert.equal(await provenOnGitHub('s1', 'def', github(all(() => run('s1')))), false, 'another live bundle');
  assert.equal(await provenOnGitHub('s1', 'abc', github(all((part) => (part === 2 ? [] : run('s1'))))), false, 'a part is missing');
  assert.equal(await provenOnGitHub('s1', 'abc', github(all(() => run('s1', 'claude/x')))), false, 'not from main');
});

test('the workflow runs as many parts as the deploy asks for', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/smoke.yml'), 'utf8');
  const parts = Array.from({ length: GITHUB_PARTS }, (_, i) => i + 1).join(', ');
  assert.match(wf.slice(wf.indexOf('  skew-part:'), wf.indexOf('  skew:')), new RegExp(`part: \\[${parts}\\][\\s\\S]*--shard \\$\\{\\{ matrix\\.part \\}\\}/${GITHUB_PARTS}`));
});
