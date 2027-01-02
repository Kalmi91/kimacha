import { DEFAULT_RATE, parseRate } from '@/lib/speech/listening';
import { localDateString } from '@/lib/usageStats';

// The pure part of the Listening player: how much was really played today, and the saved forms. No I/O.

/** The daily goal in minutes: an hour, until the learner sets another one. */
export const GOAL_DEFAULT = 60;
export const GOAL_STEP = 5;
export const GOAL_MIN = 5;
export const GOAL_MAX = 240;
export const GOAL_CHOICES = [15, 30, 60, 90] as const;
export const clampGoal = (minutes: number): number => Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(minutes)));
export const parseGoal = (raw: unknown): number => (typeof raw === 'number' && Number.isFinite(raw) ? clampGoal(raw) : GOAL_DEFAULT);

/** The resume keys (lib/resumeStore.ts), per language pair like every resume value. */
export const DAY_KEY = 'listening-day';
export const PLACE_KEY = 'listening-place';
export const BOOK_PLACES_KEY = 'listening-books';
export const GOAL_KEY = 'listening-goal';
export const UNDERSTOOD_KEY = 'listening-understood';

/** The seconds played on one local day. */
export interface ListenDay {
  date: string;
  seconds: number;
}

/** The last moment the player was seen playing. */
export interface PlayMark {
  /** ms */
  at: number;
  /** Seconds into the recording. */
  position: number;
  rate: number;
}

/**
 * The seconds listened between two reports of the player. The clock and the recording must both have moved: a pause or a
 * stalled download moves only the clock, a seek only the recording. A report that comes minutes late (the app was held back in the
 * background while the sound went on) still counts in full.
 */
export function playedSince(mark: PlayMark, at: number, position: number): number {
  return Math.max(0, Math.min((at - mark.at) / 1000, (position - mark.position) / mark.rate));
}

/** Today's count (0 on a new day). */
export const secondsToday = (day: ListenDay, now: Date): number => (day.date === localDateString(now) ? day.seconds : 0);

/** Adds the `seconds` that ended at `now`; the part before local midnight belongs to yesterday. */
export function addPlayed(day: ListenDay, seconds: number, now: Date): ListenDay {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const ofToday = Math.min(seconds, (now.getTime() - midnight) / 1000);
  // the same day: all of it (`seconds` never reaches back over a midnight that was already counted)
  return { date: localDateString(now), seconds: secondsToday(day, now) + ofToday };
}

export function parseDay(raw: unknown): ListenDay {
  const r = (raw ?? {}) as Partial<ListenDay>;
  return typeof r.date === 'string' && typeof r.seconds === 'number' && Number.isFinite(r.seconds) && r.seconds >= 0
    ? { date: r.date, seconds: r.seconds }
    : { date: '', seconds: 0 };
}

/** Where the listener stopped. */
export interface Place {
  trackId: string | null;
  position: number;
  rate: number;
}

export function parsePlace(raw: unknown): Place {
  const r = (raw ?? {}) as Partial<Place>;
  return {
    trackId: typeof r.trackId === 'string' ? r.trackId : null,
    position: typeof r.position === 'number' && Number.isFinite(r.position) && r.position > 0 ? r.position : 0,
    rate: r.rate === undefined ? DEFAULT_RATE : parseRate(r.rate),
  };
}

/** The place in this queue: a recording that is gone means the start of the first one. */
export function placeIn(place: Place, tracks: readonly { id: string; durationSec: number }[]): { index: number; position: number } {
  const index = tracks.findIndex((track) => track.id === place.trackId);
  if (index < 0) return { index: 0, position: 0 };
  const { durationSec } = tracks[index];
  return { index, position: durationSec > 0 && place.position >= durationSec - 1 ? 0 : place.position };
}

/** Where the listener stopped in every audiobook, by the book's id. */
export type BookPlaces = Record<string, { trackId: string; position: number }>;

export function parseBookPlaces(raw: unknown): BookPlaces {
  const places: BookPlaces = {};
  for (const [id, one] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    const { trackId, position } = parsePlace(one);
    if (trackId !== null) places[id] = { trackId, position };
  }
  return places;
}

/** What a learner can say about how much of an audiobook's part they understood, in percent. */
export const UNDERSTOOD_STEPS = [0, 25, 50, 75, 100] as const;

/** How much was understood of every part of an audiobook (by its id), and the last one heard to its end: the question is about that one. */
export interface Understood {
  percents: Readonly<Record<string, number>>;
  heard: { id: string; title: string } | null;
}

export function parseUnderstood(raw: unknown): Understood {
  const r = (raw ?? {}) as { percents?: unknown; heard?: { id?: unknown; title?: unknown } | null };
  const percents: Record<string, number> = {};
  for (const [id, one] of Object.entries((r.percents ?? {}) as Record<string, unknown>)) {
    if (typeof one === 'number' && (UNDERSTOOD_STEPS as readonly number[]).includes(one)) percents[id] = one;
  }
  const { id, title } = r.heard ?? {};
  return { percents, heard: typeof id === 'string' && typeof title === 'string' ? { id, title } : null };
}

/** The place in an audiobook: a part that was heard to its end means the next one, if it is there. */
export function placeInBook(
  place: { trackId: string; position: number } | undefined,
  tracks: readonly { id: string; durationSec: number; stopAfter?: boolean }[],
): { index: number; position: number } {
  if (!place) return { index: 0, position: 0 };
  const at = placeIn({ ...place, rate: DEFAULT_RATE }, tracks);
  const ended = tracks[at.index]?.id === place.trackId && at.position === 0 && place.position > 0;
  return ended && !tracks[at.index].stopAfter && at.index + 1 < tracks.length ? { index: at.index + 1, position: 0 } : at;
}
