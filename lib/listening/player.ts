import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/lib/database';
import { activePairOf } from '@/lib/db/cardPairs';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { DEFAULT_RATE } from '@/lib/speech/listening';

import { makePlayer, setBackgroundAudio, type AudioPlayer, type AudioStatus } from './audio';
import { onOtherAudio } from './audioInterrupt';
import { sourceOf, type Track } from './library';
import { DAY_KEY, PLACE_KEY, addPlayed, parseDay, parsePlace, placeIn, playedSince, type ListenDay, type PlayMark } from './progress';

// The one Listening player of the app. It lives here and not in the screen, so it goes on when the learner leaves the screen, and
// with the screen locked.
//
// In the background Android stops React Native's timers (JavaTimerManager), but the player's own events still arrive. So whatever has
// to happen there (the next recording, the count, the saving) hangs on the player's status event, never on a setTimeout. There is one
// expo-audio player for the whole queue, and the next recording is put into it: the media session and the foreground service that
// keep the app alive belong to that player. (expo-audio's own AudioPlaylist has no lock-screen controls and no such service.)

export interface ListeningState {
  /** The saved values are read. */
  ready: boolean;
  tracks: Track[];
  index: number;
  playing: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  rate: number;
  day: ListenDay;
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
  tracks: [],
  index: 0,
  playing: false,
  position: 0,
  duration: 0,
  rate: DEFAULT_RATE,
  day: { date: '', seconds: 0 },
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
/** The queue index in `player` (-1 = none yet). */
let loaded = -1;
let loadedAt = 0;
/** The loaded recording has sounded: only then does "not playing" mean that somebody paused it. */
let sounded = false;
let mark: PlayMark | null = null;
let unsaved = 0;
/** The language pair the queue, the count and the place belong to. */
let pair: string | null = null;
let background = false;
let onLockScreen = false;

const track = (): Track | undefined => state.tracks[state.index];

const currentPair = async (): Promise<string | null> => {
  const onboarding = await getDb().getOnboarding();
  return onboarding ? activePairOf(onboarding) : null;
};

async function save(): Promise<void> {
  unsaved = 0;
  const { day, position, rate } = state;
  const trackId = track()?.id ?? null;
  try {
    // The store writes under the pair of the moment: after a language switch this would land in the other language.
    if ((await currentPair()) !== pair) {
      silence();
      return;
    }
    await saveResumeValue(getDb(), DAY_KEY, day);
    await saveResumeValue(getDb(), PLACE_KEY, { trackId, position, rate });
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
  const at = Date.now();
  if (mark) {
    const seconds = playedSince(mark, at, s.currentTime);
    if (seconds > 0) {
      unsaved += seconds;
      set({ day: addPlayed(state.day, seconds, new Date(at)) });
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
  if (state.index + 1 < state.tracks.length) {
    start(state.index + 1, 0);
    return;
  }
  // the end of the queue: back to the start of the last one, and the lock-screen controls go
  player?.pause();
  void player?.seekTo(0);
  set({ position: 0 });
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
  loaded = index;
  loadedAt = Date.now();
  sounded = false;
  mark = null;
  set({ index, position, duration: state.tracks[index].durationSec, failed: false });
  if (position > 0) void player.seekTo(position);
}

/** Plays a recording: from `position` when it is not in the player yet, else on from where it stands. */
function start(index: number, position: number): void {
  if (!state.tracks[index]) return;
  if (loaded !== index || state.failed) load(index, position);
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

/**
 * The queue of the active language pair and its saved values. A player that is playing this pair is left alone; anything else (another
 * language, a restart, a restored backup) starts from what is saved.
 */
export async function openListening(tracks: Track[]): Promise<void> {
  const now = await currentPair();
  if (state.ready && now === pair && state.playing) return;
  if (now !== pair) silence();
  const [day, savedPlace] = [parseDay(await loadResumeValue(getDb(), DAY_KEY)), parsePlace(await loadResumeValue(getDb(), PLACE_KEY))];
  const place = placeIn(savedPlace, tracks);
  // a paused player of the same queue keeps its recording
  if (now !== pair || state.tracks[loaded]?.id !== tracks[place.index]?.id) {
    lockScreen(false);
    loaded = -1;
  }
  pair = now;
  set({
    ready: true,
    tracks,
    ...place,
    duration: loaded === place.index && state.duration > 0 ? state.duration : (tracks[place.index]?.durationSec ?? 0),
    rate: savedPlace.rate,
    day,
    failed: false,
  });
}

export function toggle(): void {
  if (!state.playing) {
    start(state.index, state.position);
    return;
  }
  player?.pause();
  setPlaying(false);
  void save();
}

/** A tap in the list: another recording plays from its start, the current one pauses or goes on. */
export function playAt(index: number): void {
  if (index === state.index) toggle();
  else start(index, 0);
}

/** Goes to a recording and plays it only if the player was playing. */
function goTo(index: number): void {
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
  if (loaded === state.index) void player?.seekTo(to);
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
