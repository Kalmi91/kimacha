import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/lib/database';
import { activePairOf } from '@/lib/db/cardPairs';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { DEFAULT_RATE } from '@/lib/speech/listening';
import { addListenedSeconds } from '@/lib/usageTimer';

import { makePlayer, setBackgroundAudio, type AudioPlayer, type AudioStatus } from './audio';
import { onOtherAudio } from './audioInterrupt';
import { sourceOf, type Track } from './library';
import {
  BOOK_PLACES_KEY,
  DAY_KEY,
  GOAL_DEFAULT,
  GOAL_KEY,
  PLACE_KEY,
  UNDERSTOOD_KEY,
  addPlayed,
  clampGoal,
  parseBookPlaces,
  parseDay,
  parseGoal,
  parsePlace,
  parseUnderstood,
  placeIn,
  placeInBook,
  playedSince,
  type BookPlaces,
  type ListenDay,
  type PlayMark,
  type Understood,
} from './progress';

// The one Listening player of the app. It lives here and not in the screen, so it goes on when the learner leaves the screen, and
// with the screen locked.
//
// In the background Android stops React Native's timers (JavaTimerManager), but the player's own events still arrive. So whatever has
// to happen there (the next recording, the count, the saving) hangs on the player's status event, never on a setTimeout. There is one
// expo-audio player for the whole queue, and the next recording is put into it: the media session and the foreground service that
// keep the app alive belong to that player. (expo-audio's own AudioPlaylist has no lock-screen controls and no such service.)
//
// The queue is either the app's own recordings or one audiobook, each with its own remembered place.

export interface ListeningState {
  /** The saved values are read. */
  ready: boolean;
  /** The app's own recordings (the first queue). */
  recordings: Track[];
  /** The id of the audiobook that is the queue, or null: the recordings are. */
  bookId: string | null;
  /** The queue. */
  tracks: Track[];
  index: number;
  playing: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  rate: number;
  day: ListenDay;
  /** The daily goal, minutes. */
  goalMin: number;
  understood: Understood;
  /** The recording could not be played. */
  failed: boolean;
}

export const SKIP_SEC = 15;
/** "Previous" within the first seconds goes to the recording before, later to the start of this one. */
const RESTART_AFTER_SEC = 3;
/** The count and the place are saved after this much listening (and on every pause and change). */
const SAVE_EVERY_SEC = 15;
/** A finish reported this soon after a change belongs to the recording before. */
const STALE_FINISH_MS = 500;

const INITIAL: ListeningState = {
  ready: false,
  recordings: [],
  bookId: null,
  tracks: [],
  index: 0,
  playing: false,
  position: 0,
  duration: 0,
  rate: DEFAULT_RATE,
  day: { date: '', seconds: 0 },
  goalMin: GOAL_DEFAULT,
  understood: { percents: {}, heard: null },
  failed: false,
};

let state = INITIAL;
const listeners = new Set<() => void>();
const set = (patch: Partial<ListeningState>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const listeningState = (): ListeningState => state;
export const useListening = (): ListeningState => useSyncExternalStore(subscribe, listeningState, listeningState);

let player: AudioPlayer | null = null;
/** The id of the recording in `player` that belongs to the queue (null = none). */
let loaded: string | null = null;
let loadedAt = 0;
/** The loaded recording has sounded: only then does "not playing" mean that somebody paused it. */
let sounded = false;
let mark: PlayMark | null = null;
let unsaved = 0;
/** The language pair the queue, the count and the place belong to. */
let pair: string | null = null;
let background = false;
let onLockScreen = false;
/** The parts that can play of every audiobook, by its id (audiobooks.ts keeps it up to date). */
let books: ReadonlyMap<string, Track[]> = new Map();
let bookPlaces: BookPlaces = {};
/** Where the recordings were left for a book. */
let recordingsPlace = { trackId: null as string | null, position: 0 };

const track = (): Track | undefined => state.tracks[state.index];

/** Notes the place of the queue, before it is saved or left. */
function notePlace(): void {
  const trackId = track()?.id;
  if (!trackId) return;
  if (state.bookId === null) recordingsPlace = { trackId, position: state.position };
  else bookPlaces = { ...bookPlaces, [state.bookId]: { trackId, position: state.position } };
}

const currentPair = async (): Promise<string | null> => {
  const onboarding = await getDb().getOnboarding();
  return onboarding ? activePairOf(onboarding) : null;
};

async function save(): Promise<void> {
  unsaved = 0;
  const { day, position, rate } = state;
  const trackId = track()?.id ?? null;
  notePlace();
  const places = bookPlaces;
  try {
    // The store writes under the pair of the moment: after a language switch this would land in the other language.
    if ((await currentPair()) !== pair) {
      silence();
      return;
    }
    await saveResumeValue(getDb(), DAY_KEY, day);
    await saveResumeValue(getDb(), PLACE_KEY, { trackId, position, rate });
    if (Object.keys(places).length > 0) await saveResumeValue(getDb(), BOOK_PLACES_KEY, places);
  } catch (e) {
    console.warn('listening: could not save', e);
  }
}

// Playing in the background is allowed while the player plays, and while it is paused from the lock screen (it may go on from there).
function settleBackground(): void {
  const on = state.playing || (background && AppState.currentState !== 'active');
  if (on === background) return;
  background = on;
  void setBackgroundAudio(on);
}

function setPlaying(playing: boolean): void {
  if (playing !== state.playing) set({ playing });
  settleBackground();
}

function lockScreen(on: boolean): void {
  const current = track();
  if (!player || !current) return;
  if (!on) {
    if (onLockScreen) player.setActiveForLockScreen(false);
    onLockScreen = false;
    return;
  }
  const metadata = {
    title: current.title,
    artist: 'Kimacha',
    albumTitle: current.bookTitle === current.title ? current.level : current.bookTitle,
  };
  if (onLockScreen) player.updateLockScreenMetadata(metadata);
  else player.setActiveForLockScreen(true, metadata, { showSeekForward: true, showSeekBackward: true });
  onLockScreen = true;
}

function onStatus(s: AudioStatus): void {
  // a late word about a recording that is not in the queue any more (deleted, or another language)
  if (loaded === null) return;
  const at = Date.now();
  if (mark) {
    const seconds = playedSince(mark, at, s.currentTime);
    if (seconds > 0) {
      unsaved += seconds;
      set({ day: addPlayed(state.day, seconds, new Date(at)) });
      addListenedSeconds(seconds);
    }
  }
  mark = s.playing && !s.didJustFinish ? { at, position: s.currentTime, rate: state.rate } : null;

  if (s.error) {
    set({ failed: true });
    setPlaying(false);
    return;
  }
  if (s.didJustFinish) {
    if (at - loadedAt >= STALE_FINISH_MS) finished();
    return;
  }
  set({ position: s.currentTime, ...(s.duration > 0 ? { duration: s.duration } : null) });
  if (s.playing) {
    sounded = true;
    setPlaying(true);
  } else if (sounded && s.isLoaded && !s.isBuffering && state.playing) {
    // paused from the lock screen, by a call or by another app
    setPlaying(false);
    void save();
    return;
  }
  if (unsaved >= SAVE_EVERY_SEC) void save();
}

function finished(): void {
  const ended = track();
  // the app's own recordings have questions for that
  if (ended && state.bookId !== null) setUnderstood({ ...state.understood, heard: { id: ended.id, title: ended.title } });
  const stopHere = ended?.stopAfter;
  if (!stopHere && state.index + 1 < state.tracks.length) {
    start(state.index + 1, 0);
    return;
  }
  // the end of the queue: back to the start of the last one, and the lock-screen controls go
  player?.pause();
  // before a part that is not downloaded the place stays at the end, so that the book goes on with that part once it is there
  if (!stopHere) void player?.seekTo(0);
  set({ position: stopHere ? state.duration : 0 });
  setPlaying(false);
  lockScreen(false);
  void save();
}

/** Puts a recording into the player, standing at `position`. A player that was playing plays it at once. */
function load(index: number, position: number): void {
  const source = sourceOf(state.tracks[index].source);
  if (player) {
    player.replace(source);
  } else {
    player = makePlayer(source);
    player.addListener('playbackStatusUpdate', onStatus);
  }
  loaded = state.tracks[index].id;
  loadedAt = Date.now();
  sounded = false;
  mark = null;
  set({ index, position, duration: state.tracks[index].durationSec, failed: false });
  if (position > 0) void player.seekTo(position);
}

/** Plays a recording: from `position` when it is not in the player yet, else on from where it stands. */
function start(index: number, position: number): void {
  if (!state.tracks[index]) return;
  if (loaded !== state.tracks[index].id || state.failed) load(index, position);
  if (!player) return;
  // the web makes a new element for every recording, which starts at 1x
  player.shouldCorrectPitch = true;
  player.setPlaybackRate(state.rate, 'high');
  setPlaying(true);
  player.play();
  lockScreen(true);
  void save();
}

/** Stops the sound and gives the audio settings and the lock screen back. */
function silence(): void {
  if (!player) return;
  player.pause();
  setPlaying(false);
  lockScreen(false);
}

/** Saves one value at once, unless the language was switched meanwhile. */
function keep(key: string, value: unknown): void {
  void (async () => {
    try {
      if ((await currentPair()) === pair) await saveResumeValue(getDb(), key, value);
    } catch (e) {
      console.warn('listening: could not save', e);
    }
  })();
}

/** The minutes to listen a day. */
export function setGoal(minutes: number): void {
  const goalMin = clampGoal(minutes);
  set({ goalMin });
  keep(GOAL_KEY, goalMin);
}

function setUnderstood(understood: Understood): void {
  set({ understood });
  keep(UNDERSTOOD_KEY, understood);
}

/** The learner says how much of a recording they understood. */
export const rateUnderstood = (id: string, percent: number): void =>
  setUnderstood({ ...state.understood, percents: { ...state.understood.percents, [id]: percent } });

/** The learner picked what to hear: the question is no longer about the one that ended before. */
function forgetHeard(): void {
  if (state.understood.heard) setUnderstood({ ...state.understood, heard: null });
}

/** Makes a queue the current one, standing at `place`. What plays goes on until start() puts the new recording in. */
function enter(bookId: string | null, tracks: Track[], place: { index: number; position: number }): void {
  notePlace();
  set({ bookId, tracks, ...place, duration: tracks[place.index]?.durationSec ?? 0, failed: false });
}

/**
 * The parts of the audiobooks that can play now. A book that is the queue goes on with its new parts; if the part in the player is
 * gone, the sound stops here, before the caller deletes the file.
 */
export function setBookQueues(queues: ReadonlyMap<string, Track[]>): void {
  books = queues;
  if (state.bookId === null) return;
  const { tracks: before, index: at } = state;
  const tracks = queues.get(state.bookId) ?? [];
  const index = tracks.findIndex((one) => one.id === before[at]?.id);
  if (index >= 0) {
    set({ tracks, index });
    return;
  }
  silence();
  loaded = null;
  mark = null;
  const later = new Set(before.slice(at).map((one) => one.id));
  const next = tracks.findIndex((one) => later.has(one.id));
  if (tracks.length > 0) {
    set({ tracks, index: next < 0 ? tracks.length - 1 : next, position: 0 });
  } else {
    const { [state.bookId]: _gone, ...others } = bookPlaces;
    bookPlaces = others;
    set({ bookId: null, tracks: state.recordings, ...placeIn({ ...recordingsPlace, rate: state.rate }, state.recordings) });
  }
  set({ duration: track()?.durationSec ?? 0, failed: false });
  void save();
}

/**
 * The queue of the active language pair and its saved values. A player that is playing this pair is left alone; anything else (another
 * language, a restart, a restored backup) starts from what is saved.
 */
export async function openListening(recordings: Track[]): Promise<void> {
  const now = await currentPair();
  if (state.ready && now === pair && state.playing) return;
  if (now !== pair) silence();
  const [day, savedPlace] = [parseDay(await loadResumeValue(getDb(), DAY_KEY)), parsePlace(await loadResumeValue(getDb(), PLACE_KEY))];
  const understood = parseUnderstood(await loadResumeValue(getDb(), UNDERSTOOD_KEY));
  const goalMin = parseGoal(await loadResumeValue(getDb(), GOAL_KEY));
  const savedBooks = parseBookPlaces(await loadResumeValue(getDb(), BOOK_PLACES_KEY));
  const inBook = [...books].find(([, parts]) => parts.some((part) => part.id === savedPlace.trackId));
  const bookId = inBook?.[0] ?? null;
  const queue = inBook?.[1] ?? recordings;
  const { trackId, position } = savedPlace;
  const place = inBook && trackId !== null ? placeInBook({ trackId, position }, queue) : placeIn(savedPlace, queue);
  if (now !== pair) recordingsPlace = { trackId: null, position: 0 };
  // a paused player of the same queue keeps its recording
  if (now !== pair || loaded !== queue[place.index]?.id) {
    lockScreen(false);
    loaded = null;
  }
  pair = now;
  bookPlaces = savedBooks;
  set({
    ready: true,
    recordings,
    bookId,
    tracks: queue,
    ...place,
    duration: loaded !== null && state.duration > 0 ? state.duration : (queue[place.index]?.durationSec ?? 0),
    rate: savedPlace.rate,
    day,
    goalMin,
    understood,
    failed: false,
  });
}

export function toggle(): void {
  if (!state.playing) {
    // at the end of a part of a book: the next one if it is there by now, else this one again
    if (state.bookId !== null && state.duration > 0 && state.position >= state.duration - 0.5) {
      const next = !track()?.stopAfter && state.index + 1 < state.tracks.length;
      if (!next) seek(0);
      start(state.index + (next ? 1 : 0), 0);
      return;
    }
    start(state.index, state.position);
    return;
  }
  player?.pause();
  setPlaying(false);
  void save();
}

/** A tap in the queue: another recording plays from its start, the current one pauses or goes on. */
export function playAt(index: number): void {
  if (index === state.index) {
    toggle();
    return;
  }
  forgetHeard();
  start(index, 0);
}

/** A tap on one of the app's own recordings. */
export function playRecording(index: number): void {
  if (state.bookId !== null) enter(null, state.recordings, { index, position: 0 });
  else if (index === state.index) {
    toggle();
    return;
  }
  forgetHeard();
  start(index, 0);
}

/** A tap on a part of an audiobook: like playAt, and the part where the book was left goes on from there. */
export function playPart(bookId: string, trackId: string): void {
  const tracks = books.get(bookId) ?? [];
  const index = tracks.findIndex((one) => one.id === trackId);
  if (index < 0) return;
  if (state.bookId === bookId) {
    playAt(index);
    return;
  }
  const place = placeInBook(bookPlaces[bookId], tracks);
  const position = place.index === index ? place.position : 0;
  forgetHeard();
  enter(bookId, tracks, { index, position });
  start(index, position);
}

/** The play button of an audiobook: goes on where it was left. */
export function playBook(bookId: string): void {
  if (state.bookId === bookId) {
    toggle();
    return;
  }
  const tracks = books.get(bookId) ?? [];
  if (tracks.length > 0) playPart(bookId, tracks[placeInBook(bookPlaces[bookId], tracks).index].id);
}

/** Goes to a recording and plays it only if the player was playing. */
function goTo(index: number): void {
  forgetHeard();
  if (state.playing) {
    start(index, 0);
    return;
  }
  if (player) {
    // the lock screen may start it, so it has to hold the recording the screen shows
    load(index, 0);
    if (onLockScreen) lockScreen(true);
  } else {
    set({ index, position: 0, duration: state.tracks[index].durationSec, failed: false });
  }
  void save();
}

export function next(): void {
  if (state.index + 1 < state.tracks.length) goTo(state.index + 1);
}

export function previous(): void {
  if (state.index === 0 || state.position > RESTART_AFTER_SEC) seek(0);
  else goTo(state.index - 1);
}

export function seek(position: number): void {
  const to = Math.max(0, state.duration > 0 ? Math.min(position, state.duration) : position);
  set({ position: to });
  // a recording that is not in the player yet starts from here
  if (loaded !== null && loaded === track()?.id) void player?.seekTo(to);
  if (!state.playing) void save();
}

export const skip = (seconds: number): void => seek(state.position + seconds);

export function setRate(rate: number): void {
  set({ rate });
  player?.setPlaybackRate(rate, 'high');
}

/** The speed is saved once per gesture. */
export const saveRate = (): void => void save();

onOtherAudio(() => {
  if (!state.playing && !onLockScreen) return;
  const was = state.playing;
  silence();
  if (was) void save();
});

AppState.addEventListener('change', (next) => {
  settleBackground();
  if (next !== 'active' && unsaved > 0) void save();
});
