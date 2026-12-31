// node --test: jest does not transform .mjs, like scripts/frozen-check.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';

import { MAX_FILE, MAX_FILES, tooMuch } from './web-size-check.mjs';

test('the limits of Cloudflare: a file of 25 MiB, the number of files', () => {
  assert.deepEqual(tooMuch([{ name: 'entry.js', size: MAX_FILE }]), []);
  assert.match(tooMuch([{ name: 'entry.js', size: MAX_FILE + 1 }])[0], /^entry\.js: 25\.00 MiB/);
  assert.equal(tooMuch(Array(MAX_FILES + 1).fill({ name: 'a', size: 1 })).length, 1);
});
