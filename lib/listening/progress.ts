import { DEFAULT_RATE, parseRate } from '@/lib/speech/listening';
import { localDateString } from '@/lib/usageStats';

// The pure part of the Listening player: how much was really played today, and the saved forms. No I/O.

export const DAILY_GOAL_SEC = 60 * 60;

/** The resume keys (lib/resumeStore.ts), per language pair like every resume value. */
export const DAY_KEY = 'listening-day';
export const PLACE_KEY = 'listening-place';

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
    rate: 'rate' in r ? parseRate(r.rate) : DEFAULT_RATE,
  };
}

/** The place in this queue: a recording that is gone means the start of the first one. */
export function placeIn(place: Place, tracks: readonly { id: string; durationSec: number }[]): { index: number; position: number } {
  const index = tracks.findIndex((track) => track.id === place.trackId);
  if (index < 0) return { index: 0, position: 0 };
  const { durationSec } = tracks[index];
  return { index, position: durationSec > 0 && place.position >= durationSec - 1 ? 0 : place.position };
}
