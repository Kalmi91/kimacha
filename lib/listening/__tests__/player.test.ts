import { AppState } from 'react-native';

import type { Track } from '../library';

// The player with a hand-driven expo-audio player. Only Date moves, no timer may run: Android stops React Native's timers in the
// background, so nothing here may depend on one.
const mockAudio = {
  replace: jest.fn(), play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), setPlaybackRate: jest.fn(),
  setActiveForLockScreen: jest.fn(), updateLockScreenMetadata: jest.fn(), addListener: jest.fn(),
};
const mockMake = jest.fn((_source: unknown) => mockAudio);
const mockMode = jest.fn(async (_on: boolean) => {});
jest.mock('../audio', () => ({ makePlayer: (s: unknown) => mockMake(s), setBackgroundAudio: (on: boolean) => mockMode(on) }));

const mockStore = new Map<string, unknown>();
const mockOnboarding = { source: 'hu', target: 'es' };
jest.mock('@/lib/database', () => ({ getDb: () => ({ getOnboarding: async () => ({ ...mockOnboarding }) }) }));
jest.mock('@/lib/resumeStore', () => ({
  loadResumeValue: async (_db: unknown, key: string) => mockStore.get(`${mockOnboarding.target}:${key}`) ?? null,
  saveResumeValue: async (_db: unknown, key: string, value: unknown) => {
    mockStore.set(`${mockOnboarding.target}:${key}`, value);
    return true;
  },
}));

const mockListened = jest.fn();
jest.mock('@/lib/usageTimer', () => ({ addListenedSeconds: (n: number) => mockListened(n) }));

const tracks = ['a', 'b', 'c'].map(
  (id): Track => ({ id, bookId: id, bookTitle: id.toUpperCase(), title: id.toUpperCase(), level: 'A1', durationSec: 100, source: { kind: 'file', uri: id } }),
);

let P: typeof import('../player');
let interrupt: typeof import('../audioInterrupt');
let appStateChange: (s: string) => void;

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const status = (s: object) => mockAudio.addListener.mock.calls[0][1]({ playing: true, currentTime: 0, duration: 100, didJustFinish: false, isLoaded: true, isBuffering: false, error: null, ...s });
/** `seconds` of playing, reported twice a second, from `from`. */
const listen = (from: number, seconds: number) => {
  for (let p = 0; p <= seconds; p += 0.5) {
    if (p > 0) jest.setSystemTime(Date.now() + 500);
    status({ currentTime: from + p });
  }
};
const finish = () => {
  jest.setSystemTime(Date.now() + 500);
  status({ playing: false, didJustFinish: true, currentTime: 100 });
};
const seconds = () => P.listeningState().day.seconds;
const setAppState = (s: string) => {
  (AppState as { currentState: string }).currentState = s;
  appStateChange(s);
};

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 24, 12, 0, 0), doNotFake: ['queueMicrotask', 'nextTick'] });
  jest.clearAllMocks();
  mockStore.clear();
  mockOnboarding.target = 'es';
  jest.resetModules();
  (AppState as { currentState: string }).currentState = 'active';
  jest.spyOn(require('react-native').AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    appStateChange = (s) => {
      (require('react-native').AppState as { currentState: string }).currentState = s;
      fn(s);
    };
    return { remove: () => {} };
  }) as never);
  P = require('../player');
  interrupt = require('../audioInterrupt');
  await P.openListening(tracks);
});
afterEach(() => {
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});

it('makes no native player until something plays', () => {
  expect(P.listeningState()).toMatchObject({ ready: true, index: 0, playing: false, duration: 100 });
  expect(mockMake).not.toHaveBeenCalled();
});

it('plays with the background mode on and the title on the lock screen', () => {
  P.playAt(1);
  expect(mockMake).toHaveBeenCalledWith({ uri: 'b' });
  expect(mockMode).toHaveBeenLastCalledWith(true);
  expect(mockAudio.play).toHaveBeenCalledTimes(1);
  expect(mockAudio.setActiveForLockScreen).toHaveBeenCalledWith(true, { title: 'B', artist: 'Kimacha', albumTitle: 'A1' }, { showSeekForward: true, showSeekBackward: true });
  expect(P.listeningState()).toMatchObject({ index: 1, playing: true });
});

it('goes on with the next recording in the same call as the finish, in the same native player', () => {
  P.playAt(0);
  setAppState('background');
  listen(97, 2);
  mockAudio.play.mockClear();
  finish();
  expect(mockAudio.replace).toHaveBeenCalledWith({ uri: 'b' });
  expect(mockAudio.play).toHaveBeenCalledTimes(1);
  expect(mockAudio.updateLockScreenMetadata).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'B' }));
  expect(mockMake).toHaveBeenCalledTimes(1);
  expect(mockMode).toHaveBeenCalledTimes(1);
  // the loading of the next one is not a pause
  status({ playing: false, isBuffering: true, isLoaded: false });
  expect(P.listeningState()).toMatchObject({ index: 1, playing: true, position: 0 });
});

it('ignores a finish of the recording that was just left', () => {
  P.playAt(0);
  listen(0, 2);
  P.next();
  status({ playing: false, didJustFinish: true, currentTime: 100 });
  expect(P.listeningState().index).toBe(1);
});

it('stops at the end of the queue and gives the lock screen and the audio mode back', () => {
  P.playAt(2);
  listen(98, 1);
  finish();
  expect(P.listeningState()).toMatchObject({ index: 2, playing: false, position: 0 });
  expect(mockAudio.setActiveForLockScreen).toHaveBeenLastCalledWith(false);
  expect(mockMode).toHaveBeenLastCalledWith(false);
});

it('counts only what was played: not the pause, not the seek, across recordings', () => {
  P.playAt(0);
  listen(0, 10);
  P.toggle();
  status({ playing: false, currentTime: 10 });
  jest.setSystemTime(Date.now() + 600_000);
  P.toggle();
  listen(10, 5);
  P.seek(80);
  listen(80, 5);
  finish();
  expect(seconds()).toBeGreaterThanOrEqual(20);
  expect(seconds()).toBeLessThanOrEqual(21);
  listen(0, 10);
  expect(seconds()).toBeGreaterThanOrEqual(30);
  expect(seconds()).toBeLessThanOrEqual(31);
});

it('starts a new count at local midnight while it plays', () => {
  jest.setSystemTime(new Date(2026, 11, 24, 23, 59, 50));
  P.playAt(0);
  listen(0, 20);
  expect(P.listeningState().day).toEqual({ date: '2026-12-25', seconds: 10 });
});

it('keeps the count, the place and the speed over a restart', async () => {
  P.playAt(1);
  P.setRate(1.2);
  listen(0, 20);
  setAppState('background');
  await flush();
  // killed in the background: a new process
  jest.resetModules();
  const fresh: typeof P = require('../player');
  await fresh.openListening(tracks);
  expect(fresh.listeningState()).toMatchObject({ index: 1, playing: false, position: 20, rate: 1.2 });
  expect(fresh.listeningState().day.seconds).toBeGreaterThan(16);
  mockAudio.addListener.mockClear();
  mockAudio.seekTo.mockClear();
  fresh.toggle();
  expect(mockAudio.seekTo).toHaveBeenCalledWith(20);
  expect(mockAudio.setPlaybackRate).toHaveBeenLastCalledWith(1.2, 'high');
});

it('saves while it plays in the background, without a pause', async () => {
  P.playAt(0);
  setAppState('background');
  listen(0, 16);
  await flush();
  expect((mockStore.get('es:listening-day') as { seconds: number }).seconds).toBeGreaterThanOrEqual(15);
});

it('follows a pause and a resume from the lock screen, and stays allowed in the background between them', () => {
  P.playAt(0);
  listen(0, 1);
  setAppState('background');
  status({ playing: false, currentTime: 1 });
  expect(P.listeningState().playing).toBe(false);
  expect(mockMode).toHaveBeenCalledTimes(1);
  listen(1, 1);
  expect(P.listeningState().playing).toBe(true);
  status({ playing: false, currentTime: 2 });
  setAppState('active');
  expect(mockMode).toHaveBeenLastCalledWith(false);
});

it('pauses and lets go of everything when another sound of the app starts', () => {
  P.playAt(0);
  interrupt.otherAudioStarts();
  expect(mockAudio.pause).toHaveBeenCalledTimes(1);
  expect(mockAudio.setActiveForLockScreen).toHaveBeenLastCalledWith(false);
  expect(mockMode).toHaveBeenLastCalledWith(false);
  interrupt.otherAudioStarts();
  expect(mockAudio.pause).toHaveBeenCalledTimes(1);
  P.toggle();
  expect(mockAudio.setActiveForLockScreen).toHaveBeenLastCalledWith(true, expect.anything(), expect.anything());
});

it('keeps playing when the screen is opened again', async () => {
  P.playAt(1);
  listen(0, 3);
  await P.openListening(tracks);
  expect(P.listeningState()).toMatchObject({ index: 1, playing: true, position: 3 });
});

it('stops after a language switch and writes nothing into the other language', async () => {
  P.playAt(1);
  await flush();
  mockOnboarding.target = 'en';
  listen(0, 16);
  await flush();
  expect(P.listeningState().playing).toBe(false);
  expect([...mockStore.keys()].filter((k) => k.startsWith('en:'))).toEqual([]);
  await P.openListening(tracks.slice(0, 1));
  expect(P.listeningState()).toMatchObject({ index: 0, position: 0, playing: false, day: { seconds: 0 } });
});

it('previous: the start of this one, or the one before in the first seconds; a paused player stays paused', () => {
  P.playAt(1);
  listen(0, 10);
  P.previous();
  expect(mockAudio.seekTo).toHaveBeenLastCalledWith(0);
  expect(P.listeningState()).toMatchObject({ index: 1, position: 0 });
  P.toggle();
  mockAudio.play.mockClear();
  P.previous();
  expect(P.listeningState()).toMatchObject({ index: 0, playing: false });
  expect(mockAudio.replace).toHaveBeenLastCalledWith({ uri: 'a' });
  expect(mockAudio.play).not.toHaveBeenCalled();
});

it('keeps a jump inside the recording', () => {
  P.playAt(0);
  listen(0, 5);
  P.skip(-15);
  expect(P.listeningState().position).toBe(0);
  P.skip(500);
  expect(P.listeningState().position).toBe(100);
});

it('says when a recording cannot be played, and loads it again on the next tap', () => {
  P.playAt(0);
  status({ playing: false, isLoaded: false, error: 'broken' });
  expect(P.listeningState()).toMatchObject({ failed: true, playing: false });
  P.toggle();
  expect(mockAudio.replace).toHaveBeenCalledWith({ uri: 'a' });
  expect(P.listeningState()).toMatchObject({ failed: false, playing: true });
});

describe('audiobooks', () => {
  const part = (id: string, stopAfter = false): Track => ({
    id: `q/${id}`, bookId: 'q', bookTitle: 'Quijote', title: id, level: 'C1', durationSec: 100, source: { kind: 'file', uri: `q${id}` }, ...(stopAfter ? { stopAfter } : null),
  });
  const setParts = (...parts: Track[]) => P.setBookQueues(new Map([['q', parts]]));
  const restart = async () => {
    await flush();
    jest.resetModules();
    P = require('../player');
    setParts(part('1'), part('2'));
    await P.openListening(tracks);
  };

  it('a book is a queue of its own: its parts follow each other and it stops at its end', () => {
    setParts(part('1'), part('2'));
    P.playPart('q', 'q/1');
    expect(mockAudio.setActiveForLockScreen).toHaveBeenLastCalledWith(true, { title: '1', artist: 'Kimacha', albumTitle: 'Quijote' }, expect.anything());
    listen(98, 1);
    finish();
    expect(P.listeningState()).toMatchObject({ bookId: 'q', index: 1, playing: true });
    listen(98, 1);
    finish();
    expect(P.listeningState()).toMatchObject({ bookId: 'q', index: 1, playing: false, position: 0 });
    expect(seconds()).toBeGreaterThanOrEqual(2);
  });

  it('stops before a part that is missing, and goes on with it once it is there', () => {
    setParts(part('1', true), part('3'));
    P.playBook('q');
    listen(98, 1);
    finish();
    status({ playing: false, currentTime: 100 });
    expect(P.listeningState()).toMatchObject({ index: 0, playing: false, position: 100 });
    // still missing: the part once more
    P.playBook('q');
    expect(mockAudio.seekTo).toHaveBeenLastCalledWith(0);
    expect(P.listeningState()).toMatchObject({ index: 0, playing: true, position: 0 });
    listen(98, 1);
    finish();
    setParts(part('1'), part('2'), part('3'));
    P.toggle();
    expect(mockAudio.replace).toHaveBeenLastCalledWith({ uri: 'q2' });
    expect(P.listeningState()).toMatchObject({ index: 1, playing: true });
  });

  it('remembers the place of the book and of the recordings, also over a restart', async () => {
    setParts(part('1'), part('2'));
    P.playPart('q', 'q/2');
    listen(0, 30);
    P.playRecording(2);
    expect(P.listeningState()).toMatchObject({ bookId: null, index: 2, position: 0, playing: true });
    listen(0, 5);
    P.toggle();
    await restart();
    expect(P.listeningState()).toMatchObject({ bookId: null, index: 2, position: 5 });
    mockAudio.addListener.mockClear();
    P.playBook('q');
    expect(P.listeningState()).toMatchObject({ bookId: 'q', index: 1, position: 30, playing: true });
    expect(mockAudio.seekTo).toHaveBeenLastCalledWith(30);
    P.playBook('q');
    expect(P.listeningState().playing).toBe(false);
    await restart();
    expect(P.listeningState()).toMatchObject({ bookId: 'q', index: 1, position: 30, playing: false });
  });

  it('another part than the remembered one starts at its beginning; an unknown one does nothing', () => {
    setParts(part('1'), part('2'));
    P.playPart('q', 'q/2');
    listen(0, 30);
    P.playPart('q', 'q/1');
    expect(P.listeningState()).toMatchObject({ index: 0, position: 0 });
    P.playPart('q', 'q/9');
    P.playBook('none');
    expect(P.listeningState()).toMatchObject({ index: 0, playing: true });
    P.playPart('q', 'q/1');
    expect(P.listeningState().playing).toBe(false);
  });

  it('when the last part of the book goes, the recordings are back where they were', () => {
    setParts(part('1'));
    P.playRecording(1);
    listen(0, 20);
    P.playBook('q');
    P.setBookQueues(new Map());
    expect(P.listeningState()).toMatchObject({ bookId: null, index: 1, position: 20, playing: false });
    // a late word of the deleted part changes nothing
    status({ playing: false, currentTime: 77 });
    expect(P.listeningState().position).toBe(20);
    P.toggle();
    expect(mockAudio.replace).toHaveBeenLastCalledWith({ uri: 'b' });
    expect(mockAudio.seekTo).toHaveBeenLastCalledWith(20);
  });
});

it('gives what was played to the learning time, in the background too', () => {
  P.playAt(0);
  setAppState('background');
  listen(0, 30);
  const given = mockListened.mock.calls.reduce((sum, [n]) => sum + n, 0);
  expect(given).toBeCloseTo(seconds());
  expect(given).toBeGreaterThanOrEqual(29);
});

it('asks how much was understood of the part of an audiobook that ended, while the next one goes on', async () => {
  const part = (n: number): Track => ({ ...tracks[0], id: `q/${n}`, bookId: 'q', title: `Part ${n}` });
  P.setBookQueues(new Map([['q', [part(1), part(2), part(3)]]]));
  P.playPart('q', 'q/1');
  listen(98, 1);
  finish();
  const heard = { id: 'q/1', title: 'Part 1' };
  expect(P.listeningState()).toMatchObject({ index: 1, playing: true, understood: { percents: {}, heard } });
  P.rateUnderstood('q/1', 50);
  await flush();
  expect(mockStore.get('es:listening-understood')).toEqual({ percents: { 'q/1': 50 }, heard });
  // the learner picks another one: the question is about that one
  P.playPart('q', 'q/3');
  expect(P.listeningState().understood).toEqual({ percents: { 'q/1': 50 }, heard: null });
  await flush();
});

it('does not ask about a recording that has questions', () => {
  P.playAt(0);
  listen(98, 1);
  finish();
  expect(P.listeningState().understood.heard).toBeNull();
});

it('keeps the daily goal the learner set, within its limits', async () => {
  expect(P.listeningState().goalMin).toBe(60);
  P.setGoal(30);
  await flush();
  expect(mockStore.get('es:listening-goal')).toBe(30);
  await P.openListening(tracks);
  expect(P.listeningState().goalMin).toBe(30);
  P.setGoal(0);
  expect(P.listeningState().goalMin).toBe(5);
  await flush();
});
