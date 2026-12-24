import { useSyncExternalStore } from 'react';

import { AUDIOBOOK_CATALOGUE_URL } from './audiobookConfig';
import { PartError, canDownload, fetchPart, freeSpace, listParts, partUri, readCatalogue, removeBook, removePart, writeCatalogue } from './audiobookFiles';
import { allowedAddress, bookBytes, bookTracks, catalogueText, mergeCatalogue, parseCatalogue, partKey, partUrl, type Audiobook, type BookPart, type Catalogue } from './catalogue';
import type { Track } from './library';
import { setBookQueues } from './player';

// The audiobooks of the app: the catalogue, what of it is on the phone, and the one download queue. It lives here and not in the
// screen, so a download goes on when the learner leaves the screen. Every change of what is on the phone goes to the player
// (setBookQueues): a part that arrives joins the book that plays, one that is deleted leaves it first and its file goes after that.

export interface Problem {
  /** network: the queue stopped. file: a part is wrong on the server. space: nothing (more) was started. delete: files stayed. */
  kind: 'network' | 'file' | 'space' | 'delete';
  bookId: string;
  /** space: the free bytes it takes. */
  bytes?: number;
}

export interface AudiobookState {
  /** What is on the phone has been read (and the last good catalogue). */
  ready: boolean;
  books: Audiobook[];
  /** The keys (catalogue.ts partKey) of the whole parts on the phone. */
  onPhone: ReadonlySet<string>;
  /** All audiobook files together, of every language. */
  usedBytes: number;
  /** The keys that are waiting; the first one is downloading. */
  waiting: readonly string[];
  /** What has arrived of the first one. */
  arrived: number;
  problem: Problem | null;
  /** The catalogue could not be fetched. */
  offline: boolean;
}

interface Job {
  key: string;
  book: Audiobook;
  part: BookPart;
  cancelled: boolean;
}

/** Left free on the phone next to the downloads. */
export const SPARE_BYTES = 100 * 1048576;
const REFRESH_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20000;

let state: AudiobookState = { ready: false, books: [], onPhone: new Set(), usedBytes: 0, waiting: [], arrived: 0, problem: null, offline: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<AudiobookState>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const audiobookState = (): AudiobookState => state;
export const useAudiobooks = (): AudiobookState => useSyncExternalStore(subscribe, audiobookState, audiobookState);

let catalogue: Catalogue | null = null;
let sizes = new Map<string, number>();
let queue: Job[] = [];
let stopActive: (() => void) | null = null;
let working = false;
/** Deletions, one after another; a download waits for them. */
let deleting: Promise<unknown> = Promise.resolve();

const isWhole = (book: Audiobook, part: BookPart): boolean => sizes.get(partKey(book.id, part.id)) === part.bytes;

/** Tells the screen and the player what there is now. */
function publish(): void {
  const books = catalogue?.books ?? [];
  const onPhone = new Set<string>();
  const queues = new Map<string, Track[]>();
  for (const book of books) {
    for (const part of book.parts) if (isWhole(book, part)) onPhone.add(partKey(book.id, part.id));
    queues.set(
      book.id,
      bookTracks(book, (part) => {
        if (!canDownload) return partUrl(catalogue!, part);
        const key = partKey(book.id, part.id);
        return onPhone.has(key) ? partUri(key) : null;
      }),
    );
  }
  setBookQueues(queues);
  set({ books, onPhone, usedBytes: [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0) });
}

let started: Promise<void> | null = null;
let refreshing: Promise<void> | null = null;
let fetchedAt = -Infinity;

async function start(): Promise<void> {
  try {
    sizes = await listParts();
    const kept = await readCatalogue();
    if (kept) catalogue = parseCatalogue(kept, AUDIOBOOK_CATALOGUE_URL);
  } catch (e) {
    console.warn('audiobooks: could not read what is on the phone', e);
  }
  publish();
  set({ ready: true });
}

/** The books on the phone (awaited), then the catalogue from the internet if the last one is older than an hour (not awaited). */
export async function openAudiobooks(): Promise<void> {
  if (!AUDIOBOOK_CATALOGUE_URL) return;
  await (started ??= start());
  if (Date.now() - fetchedAt > REFRESH_MS) void refreshCatalogue();
}

export function refreshCatalogue(): Promise<void> {
  return (refreshing ??= fetchCatalogue().finally(() => {
    refreshing = null;
  }));
}

async function fetchCatalogue(): Promise<void> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FETCH_TIMEOUT_MS);
  try {
    if (!allowedAddress(AUDIOBOOK_CATALOGUE_URL)) throw new Error('the address is not https');
    const response = await fetch(AUDIOBOOK_CATALOGUE_URL, { signal: abort.signal, cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const fresh = parseCatalogue(await response.text(), AUDIOBOOK_CATALOGUE_URL);
    if (!fresh) throw new Error('not a catalogue');
    catalogue = mergeCatalogue(fresh, catalogue, (book) => book.parts.some((part) => isWhole(book, part)) || queue.some((job) => job.book.id === book.id));
    fetchedAt = Date.now();
    publish();
    set({ offline: false });
    await removeUnknown();
    await writeCatalogue(catalogueText(catalogue));
  } catch (e) {
    console.warn('audiobooks: could not fetch the catalogue', e);
    if (Date.now() - fetchedAt > REFRESH_MS) set({ offline: true });
  } finally {
    clearTimeout(timer);
  }
}

/** Files that belong to no part any more (a book that was cut again) cannot be played or deleted by hand: they go. */
async function removeUnknown(): Promise<void> {
  const busy = new Set(queue.map((job) => job.key));
  const stale = [...sizes.keys()].filter((key) => !state.onPhone.has(key) && !busy.has(key));
  if (stale.length === 0) return;
  await remove(stale, async () => {
    for (const key of stale) await removePart(key);
  });
}

const fail = (problem: Problem) => set({ problem });

/** Downloads these parts of a book (default: all that are missing), after what is waiting already. */
export async function download(book: Audiobook, parts: readonly BookPart[] = book.parts): Promise<void> {
  const isWanted = (part: BookPart) => !isWhole(book, part) && !queue.some((job) => !job.cancelled && job.key === partKey(book.id, part.id));
  set({ problem: null });
  const need = bookBytes(parts.filter(isWanted)) + bookBytes(queue.map((job) => job.part)) + SPARE_BYTES;
  if ((await freeSpace()) < need) {
    fail({ kind: 'space', bookId: book.id, bytes: need });
    return;
  }
  // asked again: another tap may have come in while the phone was asked for its space
  queue = [...queue, ...parts.filter(isWanted).map((part) => ({ key: partKey(book.id, part.id), book, part, cancelled: false }))];
  showQueue();
  void work();
}

const showQueue = () => set({ waiting: queue.map((job) => job.key) });

/** Takes the jobs out of the queue; the one that downloads is stopped. */
function drop(which: (job: Job) => boolean): void {
  if (queue[0] && which(queue[0])) {
    stopActive?.();
    set({ arrived: 0 });
  }
  for (const job of queue) if (which(job)) job.cancelled = true;
  queue = queue.filter((job) => !job.cancelled);
  showQueue();
}
export const cancelPart = (key: string): void => drop((job) => job.key === key);
export const cancelBook = (bookId: string): void => drop((job) => job.book.id === bookId);

async function work(): Promise<void> {
  if (working) return;
  working = true;
  while (queue.length > 0) {
    const job = queue[0];
    const problem = await fetchJob(job);
    stopActive = null;
    if (job.cancelled) continue; // it is out of the queue already
    if (!problem) sizes.set(job.key, job.part.bytes);
    // without a connection or space the rest would only fail one by one
    queue = problem && problem.kind !== 'file' ? [] : queue.filter((other) => other !== job);
    set({ arrived: 0, ...(problem ? { problem } : null) });
    showQueue();
    if (!problem) publish();
  }
  working = false;
}

async function fetchJob(job: Job): Promise<Problem | null> {
  const { key, book, part } = job;
  for (let attempt = 1; ; attempt += 1) {
    await deleting;
    if (job.cancelled) return null;
    const need = part.bytes + SPARE_BYTES;
    if ((await freeSpace()) < need) return { kind: 'space', bookId: book.id, bytes: need };
    if (job.cancelled) return null;
    try {
      const transfer = fetchPart(key, partUrl(catalogue!, part), part, (arrived) => {
        if (!job.cancelled) set({ arrived });
      });
      stopActive = transfer.stop;
      await transfer.done;
      // cancelled in the very last moment: the learner does not want it
      if (job.cancelled) await removePart(key).catch(() => {});
      return null;
    } catch (e) {
      if (job.cancelled) return null;
      console.warn('audiobooks: a part did not arrive', key, e);
      const kind = e instanceof PartError ? e.kind : 'file';
      // once more: Android cuts the connection of an app that was away for a while
      if (kind === 'file' || attempt === 2) return { kind, bookId: book.id };
    }
  }
}

/** The player and the screen let go of the parts first, then `unlink` deletes them. */
async function remove(keys: readonly string[], unlink: () => Promise<void>): Promise<boolean> {
  const before = keys.filter((key) => sizes.has(key)).map((key) => [key, sizes.get(key)!] as const);
  for (const [key] of before) sizes.delete(key);
  publish();
  const run = deleting.then(unlink);
  deleting = run.catch(() => {});
  try {
    await run;
    return true;
  } catch (e) {
    console.warn('audiobooks: could not delete', e);
    // what is still there is shown again
    const left = await listed();
    for (const [key, bytes] of before) if (!left || left.has(key)) sizes.set(key, bytes);
    publish();
    return false;
  }
}

const listed = async (): Promise<Map<string, number> | null> => {
  if (working) return null; // listParts deletes half files, also the one that is arriving
  return listParts().catch(() => null);
};

export async function deletePart(bookId: string, partId: string): Promise<void> {
  const key = partKey(bookId, partId);
  set({ problem: null });
  if (!(await remove([key], () => removePart(key)))) fail({ kind: 'delete', bookId });
}

export async function deleteBook(bookId: string): Promise<void> {
  cancelBook(bookId);
  set({ problem: null });
  const keys = [...sizes.keys()].filter((key) => key.startsWith(`${bookId}/`));
  if (!(await remove(keys, () => removeBook(bookId)))) fail({ kind: 'delete', bookId });
}
