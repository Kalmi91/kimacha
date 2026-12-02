// Unit tests of scripts/frozen-check.mjs (pure parts). Run: node --test scripts/frozen-check.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { findViolations, parseDeletedLines, parseNameStatus, parseWaivers } from './frozen-check.mjs';

const P = 'lib/__tests__/a.frozen.jsonl';
const run = (nameStatus, diffs = {}, log = '') =>
  findViolations(parseNameStatus(nameStatus), (p) => parseDeletedLines(diffs[p] ?? ''), parseWaivers(log));

const addOnly = '@@ -2,0 +3 @@\n+{"id":"c"}\n';
const edited = '@@ -1 +1 @@\n-{"id":"a"}\n+{"id":"a2"}\n';

test('a pure addition passes', () => assert.equal(run(`M\t${P}`, { [P]: addOnly }).length, 0));
test('an edited line fails', () => {
  const v = run(`M\t${P}`, { [P]: edited });
  assert.equal(v.length, 1);
  assert.deepEqual(v[0].deleted, ['{"id":"a"}']);
});
test('a deleted file fails', () => assert.equal(run(`D\t${P}`).length, 1));
test('a renamed file fails', () => assert.equal(run(`R100\t${P}\tlib/b.frozen.jsonl`).length, 1));
test('appending after a last line without newline passes', () => {
  const d = '@@ -2 +2,2 @@\n-{"id":"b"}\n\\ No newline at end of file\n+{"id":"b"}\n+{"id":"c"}\n';
  assert.equal(run(`M\t${P}`, { [P]: d }).length, 0);
});
test('editing a last line without newline fails', () => {
  const d = '@@ -2 +2 @@\n-{"id":"b"}\n\\ No newline at end of file\n+{"id":"b2"}\n';
  assert.deepEqual(run(`M\t${P}`, { [P]: d })[0].deleted, ['{"id":"b"}']);
});
test('a type change fails', () => assert.equal(run(`T\t${P}`)[0].kind, 'type changed'));
test('a new file passes', () => assert.equal(run(`A\t${P}`).length, 0));
test('a non-frozen file is ignored', () => assert.equal(run('M\tlib/x.test.ts', { 'lib/x.test.ts': edited }).length, 0));
test('the trailer waives exactly its own path', () => {
  const Q = 'lib/__tests__/b.frozen.test.ts';
  const v = run(`M\t${P}\nM\t${Q}`, { [P]: edited, [Q]: edited }, `fix\n\nFrozen-change: ${P}\n`);
  assert.deepEqual(v.map((x) => x.path), [Q]);
});
