#!/usr/bin/env node
/**
 * build-web-content.mjs, writes the web content packs next to the Expo web export:
 *   <dist>/content/<pack>.json   = { "<topic id>": <lesson JSON or sidecar JSON>, ... }, compact
 * for every pack in lib/games/content/webPacks.generated.ts (written by scripts/gen-content-index.mjs). The web build does not
 * bundle the lesson JSON (the `<x>.index.web.ts` twins read these packs, lib/games/content/webPacks.ts fetches them at start).
 * Hidden legacy entries (data/legacy-packs/<pack>/<id>.json) are added for ids a merge removed, so an older open tab still finds them.
 * The topic id is the lesson's `topic` field (file name if it has none); a sidecar takes the id of the lesson with the same file name.
 * Rewrite tasks that an older open tab would crash on go into `itemsNew` (scripts/lib/late-items.mjs).
 * content/sentences-de-en.json holds the sentences of data/sentences/modesDeEn.ts, for its web twin.
 * content/sentences-hu.json, chunks-de.json and practice-es.json: the same for data/sentences/hungarian.ts, data/sentences/chunksDe.ts and
 * data/grammar/practice/a2Files.ts.
 * content/word-diff-<direction>.json: the texts of data/wordDifferences, for its web twin.
 * It also writes the looks' word pictures: <dist>/word-art-packs/ and content/word-art.json (scripts/lib/word-art-packs.mjs).
 * More than 20,000 files in <dist> fail the build too: Cloudflare takes no more in one version.
 * A pack over 24 MiB fails the build (Cloudflare Workers assets stop at 25 MiB per file).
 *
 * Run: npm run build:web-content            (writes into ./dist, after `npx expo export -p web`)
 *      node scripts/build-web-content.mjs <dist dir>
 */

import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { basename, dirname, join, resolve } from 'path';
import { splitLateItems } from './lib/late-items.mjs';
import { writeWordArtPacks } from './lib/word-art-packs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMIT = 24 * 1024 * 1024;
const MAX_FILES = 20000;
const outDir = join(resolve(process.argv[2] ?? 'dist'), 'content');

const list = readFileSync(join(root, 'lib', 'games', 'content', 'webPacks.generated.ts'), 'utf8');
const packs = [...list.matchAll(/\{ name: '([^']+)', dir: '([^']+)' \}/g)].map((m) => ({ name: m[1], dir: join(root, ...m[2].split('/')) }));
if (packs.length === 0) throw new Error('no packs in webPacks.generated.ts, run: npm run gen:content');

mkdirSync(outDir, { recursive: true });
for (const { name, dir } of packs) {
  // the lessons of the same course (data/games/grammar/<course>) give the ids, for the lesson pack and for its sidecars alike
  const lessons = join(root, 'data', 'games', 'grammar', basename(dir));
  const pack = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    if (!existsSync(join(lessons, f))) continue;
    const id = JSON.parse(readFileSync(join(lessons, f), 'utf8')).topic ?? f.slice(0, -5);
    pack[id] = splitLateItems(JSON.parse(readFileSync(join(dir, f), 'utf8')));
  }
  // hidden legacy entries: ids a merge removed, kept for older web bundles that still list them (an open tab keeps its old
  // bundle across a deploy); the new client's indexes never list them (lib/games/__tests__/legacyPackIds.test.ts)
  const legacy = join(root, 'data', 'legacy-packs', name);
  for (const f of existsSync(legacy) ? readdirSync(legacy).filter((x) => x.endsWith('.json')).sort() : []) {
    const id = f.slice(0, -5);
    if (id in pack) throw new Error(`data/legacy-packs/${name}/${f} is a live lesson again, delete the legacy copy`);
    pack[id] = JSON.parse(readFileSync(join(legacy, f), 'utf8'));
  }
  const text = JSON.stringify(pack);
  const bytes = Buffer.byteLength(text);
  if (bytes > LIMIT) {
    console.error(`${name}.json is ${(bytes / 1048576).toFixed(1)} MiB, over the 24 MiB limit`);
    process.exit(1);
  }
  writeFileSync(join(outDir, `${name}.json`), text);
  console.log(`wrote content/${name}.json (${Object.keys(pack).length} entries, ${(bytes / 1048576).toFixed(2)} MiB)`);
}

const sentences = (file) => JSON.parse(readFileSync(join(root, 'data', 'sentences', file), 'utf8'));
const modes = sentences('modes-de-en.json');
writeFileSync(join(outDir, 'sentences-de-en.json'), JSON.stringify({ grow: [...modes.grow, ...sentences('modes-de-en-words.json').grow], talks: modes.talks }));

const write = (name, pack) => writeFileSync(join(outDir, `${name}.json`), JSON.stringify(pack));
write('sentences-hu', { grow: { ...sentences('grow-hu.json'), ...sentences('grow-hu-b1.json') }, talks: [...sentences('talks-hu.json'), ...sentences('talks-hu-b1.json')] });
write('chunks-de', { steps: Object.assign({}, ...['', '-a2', '-b1', '-b2c1'].map((level) => sentences(`chunks-de${level}.json`))) });
const practice = join(root, 'data', 'grammar', 'practice', 'es');
const lessonFiles = readdirSync(practice).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(practice, f), 'utf8')));
// indefinido-imperfecto.json has the older format and is still in the bundle (lib/grammar/lessonPractice.ts)
write('practice-es', Object.fromEntries(lessonFiles.filter((file) => file.format === 2).map((file) => [file.topic, file])));

const differences = join(root, 'data', 'wordDifferences');
for (const f of readdirSync(differences).filter((x) => x.endsWith('.json'))) {
  writeFileSync(join(outDir, `word-diff-${f}`), JSON.stringify(JSON.parse(readFileSync(join(differences, f), 'utf8'))));
}

for (const [look, count] of Object.entries(writeWordArtPacks(root, dirname(outDir)))) console.log(`packed ${count} word pictures of ${look}`);
const files = readdirSync(dirname(outDir), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length;
console.log(`${files} files in the web build`);
if (files > MAX_FILES) {
  console.error(`over the ${MAX_FILES} files that Cloudflare takes in one version`);
  process.exit(1);
}
