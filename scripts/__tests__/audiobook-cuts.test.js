// Where scripts/audiobook-parts.mjs cuts, and what it writes: the app has to accept the catalogue of the script.
const { parseSilences, cutPoints, slug, byName, partId, partTitle, withBook } = require('../lib/audiobookCuts.cjs');

const pause = (at, length = 0.4) => ({ start: at - length / 2, end: at + length / 2 });

test('reads the pauses of silencedetect, also one that lasts to the end', () => {
  const log = '[silencedetect @ 0x1] silence_start: -0.01\n[silencedetect @ 0x1] silence_end: 0.52 | silence_duration: 0.53\nsize=N/A\n[silencedetect @ 0x1] silence_start: 10.5\n[silencedetect @ 0x1] silence_end: 11 | silence_duration: 0.5\n[silencedetect @ 0x1] silence_start: 59.2\n';
  expect(parseSilences(log, 60)).toEqual([{ start: 0, end: 0.52 }, { start: 10.5, end: 11 }, { start: 59.2, end: 60 }]);
  expect(parseSilences('nothing', 60)).toEqual([]);
});

test('cuts in the middle of the pause nearest to the wished place', () => {
  const { cuts, forced } = cutPoints(900, [pause(10), pause(290), pause(304), pause(330), pause(601), pause(890)], 300);
  expect(cuts).toEqual([304, 601]);
  expect(forced).toBe(0);
});

test('takes a pause that is far away rather than a word', () => {
  expect(cutPoints(600, [pause(180)], 300)).toEqual({ cuts: [180], forced: 0 });
  // one too close to the edge is no use
  expect(cutPoints(600, [pause(20)], 300)).toEqual({ cuts: [300], forced: 1 });
});

test('without any pause it cuts at the length and says so', () => {
  expect(cutPoints(900, [], 300)).toEqual({ cuts: [300, 600], forced: 2 });
});

test('a short recording stays whole, and no part is a scrap', () => {
  expect(cutPoints(400, [pause(300)], 300).cuts).toEqual([]);
  const pauses = Array.from({ length: 1000 }, (_, i) => pause(i * 3.7 + 1));
  for (const duration of [451, 700, 1234, 3600]) {
    const { cuts, forced } = cutPoints(duration, pauses, 300);
    expect(forced).toBe(0);
    const edges = [0, ...cuts, duration];
    for (let i = 1; i < edges.length; i++) {
      expect(edges[i] - edges[i - 1]).toBeGreaterThan(200);
      expect(edges[i] - edges[i - 1]).toBeLessThan(460);
    }
  }
});

test('names: accents go, numbers sort as numbers', () => {
  expect(slug('  Az ember tragédiája, 1. rész – ŐŰ ')).toBe('az-ember-tragediaja-1-resz-ou');
  expect(slug('Der Weiße Hai')).toBe('der-weisse-hai');
  expect(slug('***')).toBe('');
  expect(['10 b.mp3', '2 a.mp3', '01.mp3'].sort(byName)).toEqual(['01.mp3', '2 a.mp3', '10 b.mp3']);
  expect(partId(3, 12)).toBe('003-12');
  expect(partTitle('One', 1, 1)).toBe('One');
  expect(partTitle('One', 2, 3)).toBe('One (2/3)');
});

test('the catalogue keeps the other books, replaces this one, and the app takes it', () => {
  const book = (id, title) => ({
    id, lang: 'es', level: 'B2', title, author: '', reader: '', source: '',
    parts: [{ id: partId(1, 1), title: 'One', file: `${id}/${partId(1, 1)}.mp3`, bytes: 10, durationSec: 1.5, sha256: 'a'.repeat(64) }],
  });
  let catalogue = withBook(null, book('a', 'A'));
  catalogue = withBook(catalogue, book('b', 'B'), 'https://example.com/x');
  catalogue = withBook(catalogue, book('a', 'A2'));
  expect(catalogue.books.map((one) => one.title)).toEqual(['A2', 'B']);
  const { parseCatalogue } = require('../../lib/listening/catalogue');
  expect(parseCatalogue(JSON.stringify(catalogue), 'https://example.com/c.json')).toEqual({ baseUrl: 'https://example.com/x', books: catalogue.books });
});
