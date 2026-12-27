#!/usr/bin/env node
// Writes data/wordArtKeys.json, the list of the looks' own word pictures for Android (data/wordArtLooks.android.ts). Run it after
// pictures were added or removed: node scripts/word-art-keys.mjs. data/__tests__/wordArtAndroid.test.ts fails while it is out of step.
import { readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LOOKS } = createRequire(import.meta.url)('../plugins/withWordArt.js');

const keysOf = (look) => readdirSync(path.join(ROOT, 'assets', 'word-art', look), { recursive: true }).filter((f) => f.endsWith('.webp')).map((f) => path.basename(f, '.webp'));
const looks = LOOKS.map((look) => [look, new Set(keysOf(look))]);
// every look draws the same words: one list, and per look only what it does not have yet
const all = [...new Set(looks.flatMap(([, keys]) => [...keys]))].sort();
const missing = Object.fromEntries(looks.map(([look, keys]) => [look, all.filter((k) => !keys.has(k)).join(' ')]));
writeFileSync(path.join(ROOT, 'data', 'wordArtKeys.json'), `${JSON.stringify({ all: all.join(' '), missing }, null, 1)}\n`);
console.log(`${all.length} keys, ${Object.entries(missing).map(([look, m]) => `${look} lacks ${m ? m.split(' ').length : 0}`).join(', ')}`);
