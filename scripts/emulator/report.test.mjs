// node --test scripts/emulator/report.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { App } from './app.mjs';
import { parseDump } from './device.mjs';
import { Report } from './report.mjs';

const node = (attrs, inside) => `<node package="com.kimachaapp.kimacha.app" clickable="false" ${attrs}${inside === undefined ? '/>' : `>${inside}</node>`}`;
const report = (known) => new Report({ keyboardTop: async () => null, shot: async () => {}, crash: async () => null, clearLog: async () => {} }, fs.mkdtempSync(path.join(os.tmpdir(), 'report-')), undefined, known);

test('content under the three buttons is a fault, decoration there is not', () => {
  const app = new App({ navTop: 1184, height: 1280 });
  const nodes = parseDump([
    node('text="Tovább" bounds="[0,1150][720,1230]"'),
    node('resource-id="decor-csillampony-sparkles" bounds="[0,0][720,1280]"', node('text="✦" bounds="[10,1190][20,1203]"')),
    node('text="fine" bounds="[0,100][720,200]"'),
  ].join(''));
  assert.deepEqual(app.faultsOf(nodes), ['under the three buttons: "Tovább" ends at 1230, the buttons start at 1184']);
});

test('a fault turns the run red, a known one does not, and a check that breaks is a fault', async () => {
  const known = [{ check: 'a', text: /^old/, why: 'why' }];
  const good = report(known);
  await good.check('a', '', (fault) => fault('old thing'));
  assert.equal(good.finish('t'), 0);
  const bad = report(known);
  await bad.check('a', '', (fault) => fault('new thing'));
  await bad.check('b', '', (fault) => fault('old thing')); // known elsewhere only
  await bad.check('c', '', () => { throw new Error('broke'); });
  assert.deepEqual(bad.results.map((r) => r.faults), [['new thing'], ['old thing'], ['broke']]);
  assert.equal(bad.finish('t'), 1);
});

test('a check that is left out stays green but is named in the result', () => {
  const r = report();
  r.leftOut('small-update', 'the native part differs');
  const said = [];
  const { log } = console;
  console.log = (line) => said.push(line);
  try { assert.equal(r.finish('t'), 0); } finally { console.log = log; }
  assert.match(said.join('\n'), /1 LEFT OUT[^]*\| small-update \| LEFT OUT: the native part differs \|/);
});
