import type { PcicTarget } from '@/data/pcic';
import type { Track } from './library';

// The audiobook catalogue: a JSON file from the internet, so nothing in it is trusted. This is the pure part (no I/O): what is taken
// over, the addresses, the names on the phone and the queues.
//
// { "version": 1, "baseUrl": "https://…" ("" = the folder of the catalogue itself),
//   "books": [{ "id", "lang", "level", "title", "author", "reader", "source" (web page),
//     "parts": [{ "id", "title", "file" (below baseUrl), "bytes", "durationSec", "sha256" (may be left out) }] }] }

export const CATALOGUE_VERSION = 1;

export interface BookPart {
  id: string;
  title: string;
  file: string;
  bytes: number;
  durationSec: number;
  sha256?: string;
}

export interface Audiobook {
  id: string;
  lang: PcicTarget;
  level: string;
  title: string;
  author: string;
  reader: string;
  source: string;
  parts: BookPart[];
}

export interface Catalogue {
  /** Without a slash at the end. */
  baseUrl: string;
  books: Audiobook[];
}

const LANGS: readonly unknown[] = ['es', 'en', 'hu', 'de'] satisfies PcicTarget[];
const LEVEL = /^(A1|A2|B1|B2|C1|C2)$/;
// The names on the phone are made of the ids, never of the file names of the catalogue: no dot, no slash, no capital letter.
const ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const FILE = /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/){0,3}[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.mp3$/;
const SHA256 = /^[0-9a-f]{64}$/;
const ADDRESS = /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._~%!$&'()*+,;=:-]*)*$/;
const LOCAL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/[A-Za-z0-9._~%-]*)*$/;
const MAX_PART_BYTES = 200 * 1048576;
const MAX_BOOKS = 1000;
const MAX_PARTS = 2000;

/** https only; plain http to this computer in a development build. */
export const allowedAddress = (url: string, dev: boolean = __DEV__): boolean =>
  !/\/\.{1,2}(?:\/|$)/.test(url) && (ADDRESS.test(url) || (dev && LOCAL.test(url)));

const text = (value: unknown, max = 200): string =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max) : '';

function parsePart(raw: unknown): BookPart | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const { id, file, bytes, durationSec, sha256 } = r;
  const title = text(r.title);
  if (typeof id !== 'string' || !ID.test(id) || !title || typeof file !== 'string' || !FILE.test(file)) return null;
  if (!Number.isInteger(bytes) || (bytes as number) <= 0 || (bytes as number) > MAX_PART_BYTES) return null;
  if (typeof durationSec !== 'number' || !(durationSec > 0 && durationSec < 86400)) return null;
  if (sha256 !== undefined && (typeof sha256 !== 'string' || !SHA256.test(sha256))) return null;
  return { id, title, file, bytes: bytes as number, durationSec, ...(sha256 ? { sha256 } : null) };
}

function parseBook(raw: unknown): Audiobook | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const { id, lang, level } = r;
  const title = text(r.title);
  if (typeof id !== 'string' || !ID.test(id) || !title || !LANGS.includes(lang) || typeof level !== 'string' || !LEVEL.test(level)) return null;
  if (!Array.isArray(r.parts) || r.parts.length === 0 || r.parts.length > MAX_PARTS) return null;
  const parts = r.parts.map(parsePart);
  // a hole in the middle of a story is worse than no book
  if (!parts.every((part) => part !== null) || new Set(parts.map((part) => part.id)).size !== parts.length) return null;
  const source = typeof r.source === 'string' && ADDRESS.test(r.source) ? r.source : '';
  return { id, lang: lang as PcicTarget, level, title, author: text(r.author), reader: text(r.reader), source, parts };
}

/** The catalogue of a file, or null when it is not one (then the last good one stays). A broken book is left out, the others are kept. */
export function parseCatalogue(json: string, address: string): Catalogue | null {
  let raw: Record<string, unknown> | null;
  try {
    raw = JSON.parse(json);
  } catch {
    return null; // e.g. the login page of a hotel wifi
  }
  if (!raw || typeof raw !== 'object' || raw.version !== CATALOGUE_VERSION || !Array.isArray(raw.books) || raw.books.length > MAX_BOOKS) return null;
  const base = raw.baseUrl === '' || raw.baseUrl === undefined ? address.replace(/[^/]*$/, '') : raw.baseUrl;
  if (typeof base !== 'string' || !allowedAddress(base)) return null;
  const books: Audiobook[] = [];
  const seen = new Set<string>();
  for (const one of raw.books) {
    const book = parseBook(one);
    if (!book || seen.has(book.id)) {
      console.warn('audiobooks: a book of the catalogue is not usable', book?.id ?? text((one as { id?: unknown } | null)?.id, 80));
      continue;
    }
    seen.add(book.id);
    books.push(book);
  }
  return { baseUrl: base.replace(/\/+$/, ''), books };
}

/** The form that is kept on the phone (parseCatalogue reads it back). */
export const catalogueText = (catalogue: Catalogue): string => JSON.stringify({ version: CATALOGUE_VERSION, ...catalogue });

/** A new catalogue, and the books that it dropped but that are still on the phone. */
export function mergeCatalogue(fresh: Catalogue, old: Catalogue | null, onPhone: (book: Audiobook) => boolean): Catalogue {
  const ids = new Set(fresh.books.map((book) => book.id));
  return { ...fresh, books: [...fresh.books, ...(old?.books ?? []).filter((book) => !ids.has(book.id) && onPhone(book))] };
}

/** A part's name in the queue and on the phone. */
export const partKey = (bookId: string, partId: string): string => `${bookId}/${partId}`;

export const partUrl = (catalogue: Catalogue, part: BookPart): string => `${catalogue.baseUrl}/${part.file}`;

/**
 * The parts of a book that can play, one after another. `uriOf` gives null for a part that is not on the phone: the player stops
 * before such a hole instead of jumping over a piece of the story.
 */
export function bookTracks(book: Audiobook, uriOf: (part: BookPart) => string | null): Track[] {
  const tracks: Track[] = [];
  book.parts.forEach((part, i) => {
    const uri = uriOf(part);
    if (uri === null) return;
    const following = book.parts[i + 1];
    tracks.push({
      id: partKey(book.id, part.id),
      title: part.title,
      durationSec: part.durationSec,
      source: { kind: 'file', uri },
      bookId: book.id,
      bookTitle: book.title,
      level: book.level,
      ...(following && uriOf(following) === null ? { stopAfter: true } : null),
    });
  });
  return tracks;
}

export const bookBytes = (parts: readonly { bytes: number }[]): number => parts.reduce((sum, part) => sum + part.bytes, 0);
