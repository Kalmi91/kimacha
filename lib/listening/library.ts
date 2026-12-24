import type { AudioSource } from 'expo-audio';

import type { PcicTarget } from '@/data/pcic';
import { listeningAsset } from '@/lib/listeningPlayer';
import { listenTitle, listeningItems } from '@/lib/speech/listening';

// What the Listening screen (app/listening.tsx) can play: books of one or more chapters. Here are the bundled recordings of
// data/listening, each a book of one chapter; the audiobooks are in audiobooks.ts. A chapter may be bundled, a file on the phone or
// an address: only sourceOf() knows the difference, the queue, the counter and the screen do not.

export type TrackSource =
  | { kind: 'bundled'; id: string }
  /** On the phone (file://), or on the web an address. */
  | { kind: 'file'; uri: string }
  /** `file`: the downloaded copy, played instead of the address when there is one. */
  | { kind: 'remote'; url: string; file?: string };

export interface Chapter {
  /** Unique across all books: the place is saved under it. */
  id: string;
  title: string;
  /** Seconds (0 = not known until it plays). */
  durationSec: number;
  source: TrackSource;
}

export interface Book {
  id: string;
  level: string;
  title: string;
  chapters: Chapter[];
}

/** One item of the queue: a chapter with what the player shows of its book. */
export interface Track extends Chapter {
  bookId: string;
  bookTitle: string;
  level: string;
  /** The next chapter of the book is not on the phone: the player stops here. */
  stopAfter?: boolean;
}

/** What expo-audio is given for a source. */
export function sourceOf(source: TrackSource): AudioSource {
  switch (source.kind) {
    case 'bundled':
      return listeningAsset(source.id);
    case 'file':
      return { uri: source.uri };
    case 'remote':
      return { uri: source.file ?? source.url };
  }
}

/** The books of a target language, the easy level first (the order inside a level is the one of the Speak tab). */
export function booksFor(target: PcicTarget, titles: Parameters<typeof listenTitle>[1]): Book[] {
  return listeningItems(target)
    .map((item): Book => {
      const title = listenTitle(item.id, titles);
      return {
        id: item.id,
        level: item.level,
        title,
        chapters: [{ id: item.id, title, durationSec: item.durationSec, source: { kind: 'bundled', id: item.id } }],
      };
    })
    .sort((a, b) => a.level.localeCompare(b.level));
}

/** The queue: every chapter of every book, one after another. */
export const tracksOf = (books: readonly Book[]): Track[] =>
  books.flatMap((book) => book.chapters.map((chapter) => ({ ...chapter, bookId: book.id, bookTitle: book.title, level: book.level })));

/** The queue cut at the level changes, for the list on the screen. */
export function byLevel(tracks: readonly Track[]): { level: string; tracks: Track[] }[] {
  const groups: { level: string; tracks: Track[] }[] = [];
  for (const track of tracks) {
    const last = groups[groups.length - 1];
    if (last?.level === track.level) last.tracks.push(track);
    else groups.push({ level: track.level, tracks: [track] });
  }
  return groups;
}
