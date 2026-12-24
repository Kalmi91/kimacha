// The pure part of scripts/audiobook-parts.mjs: where to cut, and the names. No ffmpeg, no files.

/** The pauses in the text that ffmpeg's silencedetect writes: [{ start, end }] in seconds. A pause that lasts to the end has no end. */
function parseSilences(log, duration) {
  const pauses = [];
  let start = null;
  for (const [, word, value] of log.matchAll(/silence_(start|end): (-?[\d.]+(?:e-?\d+)?)/g)) {
    if (word === 'start') start = Math.max(0, Number(value));
    else if (start !== null) {
      pauses.push({ start, end: Number(value) });
      start = null;
    }
  }
  if (start !== null) pauses.push({ start, end: duration });
  return pauses;
}

/**
 * The seconds at which a recording is cut into parts of about `target` seconds: each in the middle of the pause that is nearest to
 * the wished place. `forced` counts the cuts that had to be made without any pause.
 */
function cutPoints(duration, pauses, target) {
  const shortest = target * 0.25;
  const middles = pauses.map((pause) => (pause.start + pause.end) / 2);
  const cuts = [];
  let forced = 0;
  let from = 0;
  for (;;) {
    const rest = duration - from;
    const count = Math.round(rest / target);
    if (count < 2) break;
    const wish = from + rest / count;
    const usable = middles.filter((at) => at >= from + shortest && at <= duration - shortest);
    let cut = wish;
    if (usable.length > 0) cut = usable.reduce((best, at) => (Math.abs(at - wish) < Math.abs(best - wish) ? at : best));
    else forced += 1;
    cuts.push(cut);
    from = cut;
  }
  return { cuts, forced };
}

/** "Don Quijote, 1. rész" -> "don-quijote-1-resz" */
const slug = (text) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');

/** "02" before "10", and "2" before "10" too. */
const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : 1);

/** The id of a part, which is also its file name: the source file's number and the number in it. */
const partId = (chapter, part) => `${String(chapter).padStart(3, '0')}-${String(part).padStart(2, '0')}`;

const partTitle = (title, part, count) => (count > 1 ? `${title} (${part}/${count})` : title);

/** The catalogue with this book in it: the entry of the same id is replaced where it stands. */
function withBook(catalogue, book, baseUrl) {
  const books = [...(catalogue?.books ?? [])];
  const at = books.findIndex((one) => one.id === book.id);
  if (at < 0) books.push(book);
  else books[at] = book;
  return { version: 1, baseUrl: baseUrl ?? catalogue?.baseUrl ?? '', books };
}

module.exports = { parseSilences, cutPoints, slug, byName, partId, partTitle, withBook };
