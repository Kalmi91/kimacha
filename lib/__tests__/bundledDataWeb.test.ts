// On the web some data comes from content packs (the `.web.ts` twins): the packs that scripts/build-web-content.mjs writes must give
// the same data as the bundle of the phone app.
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { a2File } from '@/data/grammar/practice/a2Files';
import { A2_TOPICS } from '@/data/grammar/practice/a2Topics';
import { chunksDe } from '@/data/sentences/chunksDe';
import { hungarianData } from '@/data/sentences/hungarian';
import { modesDeEn } from '@/data/sentences/modesDeEn';
import { prefetchContentPacks } from '@/lib/games/content/webPacks';

import { a2File as a2FileOnWeb } from '../../data/grammar/practice/a2Files.web';
import { chunksDe as chunksDeOnWeb } from '../../data/sentences/chunksDe.web';
import { hungarianData as hungarianDataOnWeb } from '../../data/sentences/hungarian.web';
import { modesDeEn as modesDeEnOnWeb } from '../../data/sentences/modesDeEn.web';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-'));

beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build-web-content.mjs', dist], { cwd: path.join(__dirname, '../..') });
  (globalThis as { fetch?: unknown }).fetch = async (url: string) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(dist, url), 'utf8')) });
  await prefetchContentPacks();
}, 60000);
afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

it('the sentences for learners of German and English', () => expect(modesDeEnOnWeb()).toEqual(modesDeEn()));
it('the sentences for learners of Hungarian', () => expect(hungarianDataOnWeb()).toEqual(hungarianData()));
it('the steps of the German sentences', () => expect(chunksDeOnWeb()).toEqual(chunksDe()));
it.each(A2_TOPICS)('the practice of %s', (topic) => expect(a2FileOnWeb(topic)).toEqual(a2File(topic)));
