// node --test: jest does not transform .mjs, like scripts/frozen-check.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';

import { shortfalls } from './coverage-merge.mjs';

const at = { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } };
// a file of two statements, hit so many times
const file = (path, ...s) => ({ [path]: { path, statementMap: { 0: at, 1: { start: { line: 2, column: 0 }, end: { line: 2, column: 1 } } }, fnMap: {}, branchMap: {}, s: { 0: s[0], 1: s[1] }, f: {}, b: {} } });
const wanted = { global: { statements: 80 }, './lib/a.ts': { statements: 95 } };

test('what one part misses another part can cover', () => {
  const parts = [{ ...file('/r/lib/a.ts', 1, 0), ...file('/r/lib/b.ts', 0, 0) }, { ...file('/r/lib/a.ts', 0, 1), ...file('/r/lib/b.ts', 2, 3) }];
  const { problems, global } = shortfalls(parts, wanted, '/r');
  assert.deepEqual(problems, []);
  assert.equal(global.statements.pct, 100);
});

test('under the threshold: of the whole, and of one file that the average would hide', () => {
  assert.deepEqual(shortfalls([{ ...file('/r/lib/a.ts', 1, 1), ...file('/r/lib/b.ts', 1, 0) }], wanted, '/r').problems, ['global: statements 50%, at least 80% is needed']);
  assert.deepEqual(shortfalls([{ ...file('/r/lib/a.ts', 1, 0), ...file('/r/lib/b.ts', 1, 1) }], wanted, '/r').problems, ['./lib/a.ts: statements 50%, at least 95% is needed']);
});

test('a file with a threshold of its own that is gone from the coverage is said', () => {
  assert.deepEqual(shortfalls([file('/r/lib/b.ts', 1, 1)], wanted, '/r').problems, ['./lib/a.ts: not in the coverage']);
});
