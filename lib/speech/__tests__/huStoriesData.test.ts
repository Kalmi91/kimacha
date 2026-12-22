// The Hungarian listening stories: unique question ids, the recording is bundled, title and teaser in every app language.
// (Answer range and unique options are in listening.test.ts.)
import * as fs from 'fs';
import * as path from 'path';
import { setLanguage, t } from '@/lib/i18n';
import { listeningItems, listenTeaser, listenTitle } from '../listening';

afterAll(() => setLanguage('en'));

it.each(listeningItems('hu').map((i) => [i.id, i] as const))('%s', (id, item) => {
  const ids = (item.questions ?? []).map((q) => q.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(fs.statSync(path.join(__dirname, '../../../assets/listening', id + '.mp3')).size).toBeGreaterThan(10_000);
  const titles = new Set<string>();
  for (const lang of ['en', 'es', 'de', 'hu']) {
    setLanguage(lang);
    const sx = t().speechTab;
    expect(listenTitle(id, sx)).not.toBe(sx.greetTitle);
    expect(listenTeaser(id, 'hu', sx)).not.toBe(sx.greetTeaser);
    expect(listenTitle(id, sx)).toBeTruthy();
    titles.add(listenTitle(id, sx));
  }
  expect(titles.size).toBe(4); // a missing translation would fall back to another language
});
