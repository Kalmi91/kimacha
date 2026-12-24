import fs from 'fs';
import path from 'path';

import { t } from '@/lib/i18n';

import { booksFor, byLevel, sourceOf, tracksOf, type Book } from '../library';

const DATA = path.resolve(__dirname, '../../../data/listening');
const items = fs.readdirSync(DATA).map((f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')) as { id: string; lang: string });

it.each(['es', 'en', 'hu', 'de'] as const)('%s: every recording of the data folder is in the queue once', (lang) => {
  const ids = tracksOf(booksFor(lang, t().speechTab)).map((x) => x.id);
  expect([...ids].sort()).toEqual(items.filter((x) => x.lang === lang).map((x) => x.id).sort());
});

it('has 26 recordings, each with an asset and its own title', () => {
  const tracks = (['es', 'en', 'hu'] as const).flatMap((lang) => tracksOf(booksFor(lang, t().speechTab)));
  expect(tracks).toHaveLength(26);
  for (const track of tracks) expect(sourceOf(track.source)).toBeTruthy();
  for (const lang of ['es', 'en', 'hu'] as const) {
    const titles = booksFor(lang, t().speechTab).map((b) => b.title);
    expect(new Set(titles).size).toBe(titles.length);
  }
});

it('puts the easy level first and groups the list by level', () => {
  const groups = byLevel(tracksOf(booksFor('es', t().speechTab)));
  expect(groups.map((x) => x.level)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
  expect(byLevel([])).toEqual([]);
});

it('plays the chapters of a book in order, and a downloaded copy instead of the address', () => {
  const book: Book = {
    id: 'book',
    level: 'B1',
    title: 'A book',
    chapters: [
      { id: 'book-1', title: 'One', durationSec: 0, source: { kind: 'remote', url: 'https://example.com/1.mp3' } },
      { id: 'book-2', title: 'Two', durationSec: 0, source: { kind: 'remote', url: 'https://example.com/2.mp3', file: 'file:///2.mp3' } },
      { id: 'book-3', title: 'Three', durationSec: 0, source: { kind: 'file', uri: 'file:///3.mp3' } },
    ],
  };
  const tracks = tracksOf([book]);
  expect(tracks.map((x) => [x.id, x.bookTitle])).toEqual([['book-1', 'A book'], ['book-2', 'A book'], ['book-3', 'A book']]);
  expect(tracks.map((x) => sourceOf(x.source))).toEqual([{ uri: 'https://example.com/1.mp3' }, { uri: 'file:///2.mp3' }, { uri: 'file:///3.mp3' }]);
});
