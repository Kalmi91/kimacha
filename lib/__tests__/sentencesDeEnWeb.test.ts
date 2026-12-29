// On the web the sentences for learners of German and English come from a content pack (data/sentences/modesDeEn.web.ts): the pack that
// scripts/build-web-content.mjs writes must give the same data as the bundle of the phone app.
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { modesDeEn } from '@/data/sentences/modesDeEn';
import { prefetchContentPacks } from '@/lib/games/content/webPacks';

import { modesDeEn as onWeb } from '../../data/sentences/modesDeEn.web';

it('the web pack holds the same sentences as the phone app', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'sentences-'));
  try {
    execFileSync(process.execPath, ['scripts/build-web-content.mjs', dist], { cwd: path.join(__dirname, '../..') });
    (globalThis as { fetch?: unknown }).fetch = async (url: string) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(dist, url), 'utf8')) });
    await prefetchContentPacks();
    expect(onWeb()).toEqual(modesDeEn());
  } finally {
    fs.rmSync(dist, { recursive: true, force: true });
  }
}, 60000);
