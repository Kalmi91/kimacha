// Where learners get stuck (server: cloud/steps.ts). Two layers:
//   - counts, from everyone: which screen was opened and how far it was done, which task was right or wrong and how, how long it took,
//     where the app was left; by language pair and level. Only sums are kept. A switch in Settings turns it off.
//   - the trail, only after a yes (components/StepsSheet.tsx): the same steps in order, under a random code.
// Never goes out: a name, an account, what the learner typed (only the kind of the mistake, lib/stepDetail.ts). The Google Play build and a development build send nothing.
import { AppState, Platform } from 'react-native';

import { appBuildTag } from './appBuild';
import { NATIVE_BASE_URL } from './cloud/origin';
import { clearFlag, isFlagSet, readNote, setFlag, writeNote } from './onceFlag';
import { selfUpdateAvailable } from './selfUpdate';

export type StepPlace = 'words' | 'grammar' | 'sentences' | 'listening' | 'exam';
/** The sums of one task or screen since the last send; `who`: pair and level, `item`: a task's id or a screen's path, `text`: its readable name. */
type TaskCount = { who: string; place: StepPlace; item: string; text: string; good: number; bad: number; quits: number; helped: number; secs: number; timed: number; wrongs: Record<string, number> };
type ScreenCount = { who: string; item: string; text: string; opened: number; started: number; finished: number; answers: number; quits: number };
/** [epoch second, place, item, what happened, kind of the wrong answer]. o opened, r right, w wrong, h asked for help, f finished, l left, b back again soon */
type TrailStep = [number, StepPlace | 'screen', string, 'o' | 'r' | 'w' | 'h' | 'f' | 'l' | 'b', string?];
export type AnswerDetail = {
  /** the task as the learner sees it */
  text?: string;
  /** a wrong option of the task, or a '#' code of lib/stepDetail.ts; never typed text */
  wrong?: string;
  helped?: boolean;
};

const OFF_KEY = 'kimacha.steps.off';
const DAY_KEY = 'kimacha.steps.day'; // the last UTC day this device was counted on
const CODE_KEY = 'kimacha.steps.code'; // the trail's code, or NO
const UNSENT_KEY = 'kimacha.steps.unsent';
const DELETE_KEY = 'kimacha.steps.delete'; // a code whose steps the server still has to delete
const NO = 'no';
// The limits of cloud/steps.ts; what is over them is not kept.
const MAX_ROWS = 200; // tasks, and screens
const MAX_TRAIL = 300;
const ITEM_MAX = 80;
const TEXT_MAX = 140;
const WRONG_MAX = 60;
const SEND_AT = 100; // a long session sends this many without waiting for the background
const RETRY_MS = 60_000;
const KEEPALIVE_MAX = 60_000; // characters; the browser refuses a larger keepalive request (64 KB)
// A look at another app is not leaving.
const SHORT_BREAK_MS = 30 * 60 * 1000;
// Longer than this on one task: the learner was doing something else.
const MAX_TASK_SECONDS = 180;

let tasks = new Map<string, TaskCount>();
let screens = new Map<string, ScreenCount>();
let trail: TrailStep[] = [];
let who = '';
let screen: { path: string; text: string; answers: number } | null = null;
let lastTask: [StepPlace, string] | null = null; // on this screen
let stepAt = 0; // when the task on the screen could be seen
let helpAsked = false;
let left: { at: number; path: string; task: [StepPlace, string] | null } | null = null;
let sending = false;
let again = false; // asked to send while one was on its way
let retryAt = 0;

/** The web version and the sideload app; not the Play build, nor an APK somebody else built. */
export const stepsPossible = (): boolean => !__DEV__ && (Platform.OS === 'web' || selfUpdateAvailable());
export const countsOn = (): boolean => stepsPossible() && !isFlagSet(OFF_KEY);
/** The learner's code when they said yes to the trail. */
export const trailCode = (): string | null => {
  const code = stepsPossible() ? readNote(CODE_KEY) : null;
  return code === NO ? null : code;
};
export const trailAsked = (): boolean => !stepsPossible() || readNote(CODE_KEY) !== null;

export function setCounts(on: boolean): void {
  if (on) return clearFlag(OFF_KEY);
  setFlag(OFF_KEY);
  tasks = new Map();
  screens = new Map();
  keepUnsent();
}

/** A yes starts a trail under a new random code; a no also deletes what was sent so far. */
export function setTrail(on: boolean): void {
  const old = trailCode();
  if (on && old) return;
  trail = [];
  if (on) {
    const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
    writeNote(CODE_KEY, Array.from({ length: 8 }, () => letters[Math.floor(Math.random() * letters.length)]).join(''));
  } else {
    if (old) writeNote(DELETE_KEY, old);
    writeNote(CODE_KEY, NO);
  }
  keepUnsent();
  void sendSteps();
}

const clean = (text: string, max: number): string => text.replace(/\s+/g, ' ').trim().slice(0, max);

function trailStep(place: TrailStep[1], item: string, what: TrailStep[3], wrong?: string): void {
  if (trailCode() && trail.length < MAX_TRAIL) trail.push([Math.floor(Date.now() / 1000), place, item, what, ...(wrong ? [wrong] : [])] as TrailStep);
}

function onTask(place: StepPlace, item: string, change: (row: TaskCount) => void): void {
  if (!countsOn()) return;
  const key = `${who}|${place}|${item}`;
  const row = tasks.get(key) ?? { who, place, item, text: '', good: 0, bad: 0, quits: 0, helped: 0, secs: 0, timed: 0, wrongs: {} };
  change(row);
  if (tasks.has(key) || tasks.size < MAX_ROWS) tasks.set(key, row);
}

function onScreen(path: string, change: (row: ScreenCount) => void): void {
  if (!countsOn()) return;
  const key = `${who}|${path}`;
  const row = screens.get(key) ?? { who, item: path, text: '', opened: 0, started: 0, finished: 0, answers: 0, quits: 0 };
  change(row);
  if (screens.has(key) || screens.size < MAX_ROWS) screens.set(key, row);
}

function sendWhenMany(): void {
  if ((tasks.size >= SEND_AT || trail.length >= SEND_AT) && Date.now() >= retryAt) void sendSteps();
}

/** The language pair and the level of what follows, as "hu-es A1". */
export function setStepsLearner(source: string, target: string, level: string): void {
  const next = `${source}-${target} ${level}`;
  if (!who) {
    // what came before the level was read belongs to the same learner
    const named = <T extends { who: string }>(rows: Map<string, T>) => [...rows.values()].map((row) => ({ ...row, who: row.who || next }));
    const early = { tasks: named(tasks), screens: named(screens), trail };
    tasks = new Map();
    screens = new Map();
    trail = [];
    putBack(early);
  }
  who = next;
}

/** `path`: the route without its query, so topic ids are in it and nothing the learner wrote. */
export function noteScreen(rawPath: string): void {
  const path = clean(rawPath, ITEM_MAX);
  if (path === screen?.path) return;
  screen = { path, text: '', answers: 0 };
  lastTask = null;
  helpAsked = false;
  stepAt = Date.now();
  onScreen(path, (row) => (row.opened += 1));
  trailStep('screen', path, 'o');
  sendWhenMany();
}

/** The readable name of the screen that is open, where its path alone does not tell it (a lesson's title). */
export function nameScreen(text: string): void {
  if (screen) onScreen(screen.path, (row) => (row.text = clean(text, TEXT_MAX)));
}

/** The lesson, round or test on the screen was done to its end. */
export function noteFinish(): void {
  if (!screen) return;
  onScreen(screen.path, (row) => (row.finished += 1));
  trailStep('screen', screen.path, 'f');
  screen.answers = 0; // another round on the same screen starts again
}

/** The learner asked for help on the task that is open: a hint, or the sound once more. */
export function noteHelp(): void {
  if (helpAsked || !screen) return;
  helpAsked = true;
  trailStep('screen', screen.path, 'h');
}

/** `item`: the id of the task or the word itself, never what the learner typed. */
export function noteAnswer(place: StepPlace, rawItem: string, right: boolean, detail: AnswerDetail = {}): void {
  const item = clean(rawItem, ITEM_MAX);
  const wrong = right ? '' : clean(detail.wrong ?? '', WRONG_MAX);
  const seconds = Math.round((Date.now() - stepAt) / 1000);
  onTask(place, item, (row) => {
    row[right ? 'good' : 'bad'] += 1;
    if (detail.text) row.text = clean(detail.text, TEXT_MAX);
    if (wrong) row.wrongs[wrong] = (row.wrongs[wrong] ?? 0) + 1;
    if (detail.helped || helpAsked) row.helped += 1;
    // several answers of one Check come in the same moment: only the first has a time
    if (seconds >= 1 && seconds <= MAX_TASK_SECONDS) {
      row.secs += seconds;
      row.timed += 1;
    }
  });
  if (screen) {
    const first = screen.answers === 0;
    screen.answers += 1;
    onScreen(screen.path, (row) => {
      row.answers += 1;
      if (first) row.started += 1;
    });
  }
  lastTask = [place, item];
  helpAsked = false;
  stepAt = Date.now();
  trailStep(place, item, right ? 'r' : 'w', wrong);
  sendWhenMany();
}

/** An undone answer, as long as it has not gone out. */
export function takeBackAnswer(place: StepPlace, rawItem: string, right: boolean): void {
  const item = clean(rawItem, ITEM_MAX);
  const row = tasks.get(`${who}|${place}|${item}`);
  const field = right ? 'good' : 'bad';
  if (row && row[field] > 0) {
    row[field] -= 1;
    if (!right) row.wrongs = {};
  }
  const last = trail[trail.length - 1];
  if (last && last[1] === place && last[2] === item && last[3] === (right ? 'r' : 'w')) trail.pop();
}

function noteLeft(by: 1 | -1): void {
  if (!left) return;
  onScreen(left.path, (row) => (row.quits += by));
  if (left.task) onTask(...left.task, (row) => (row.quits += by));
  trailStep('screen', left.path, by === 1 ? 'l' : 'b');
}

const weekOf = (day: string): number => Math.floor((Date.parse(day) / 86_400_000 + 3) / 7); // weeks start on Monday

/** What the first use of a UTC day adds to the numbers of active devices; null when today is counted already. */
function firstUseOf(today: string): { first: boolean; week: boolean; month: boolean } | null {
  const last = readNote(DAY_KEY);
  if (last !== null && last >= today) return null;
  return { first: last === null, week: last === null || weekOf(last) !== weekOf(today), month: last?.slice(0, 7) !== today.slice(0, 7) };
}

type Unsent = { tasks: TaskCount[]; screens: ScreenCount[]; trail: TrailStep[] };
const unsent = (): Unsent => ({ tasks: [...tasks.values()], screens: [...screens.values()], trail });

function keepUnsent(): void {
  writeNote(UNSENT_KEY, tasks.size || screens.size || trail.length ? JSON.stringify(unsent()) : null);
}

function loadUnsent(): void {
  try {
    const kept = JSON.parse(readNote(UNSENT_KEY) ?? 'null') as Unsent | null;
    if (kept) putBack(kept);
  } catch {
    // unreadable: these steps are lost
  }
}

/** Adds the sums of `from` to the newer ones of `to`. */
function merge<T extends TaskCount | ScreenCount>(to: Map<string, T>, from: T[], keyOf: (row: T) => string): void {
  for (const old of from) {
    const now = to.get(keyOf(old)) as Record<string, unknown> | undefined;
    if (!now) {
      if (to.size < MAX_ROWS) to.set(keyOf(old), old);
      continue;
    }
    for (const [field, value] of Object.entries(old)) if (typeof value === 'number') now[field] = (now[field] as number) + value;
    if ('wrongs' in old) for (const [wrong, n] of Object.entries(old.wrongs)) (now.wrongs as Record<string, number>)[wrong] = ((now.wrongs as Record<string, number>)[wrong] ?? 0) + n;
    now.text ||= old.text;
  }
}

function putBack(old: Unsent): void {
  merge(tasks, old.tasks, (row) => `${row.who}|${row.place}|${row.item}`);
  merge(screens, old.screens, (row) => `${row.who}|${row.item}`);
  trail = [...old.trail, ...trail].slice(0, MAX_TRAIL);
}

const call = (method: 'POST' | 'DELETE', body: string): Promise<Response> =>
  fetch((Platform.OS === 'web' ? '' : NATIVE_BASE_URL) + '/api/steps', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: body.length <= KEEPALIVE_MAX, // the learner may be closing the page
  });

/** Never throws. What could not go out waits for the next time; what the server will never take is dropped. */
export async function sendSteps(): Promise<void> {
  if (!stepsPossible()) return;
  if (sending) {
    again = true;
    return;
  }
  sending = true;
  again = false;
  const out = unsent();
  out.tasks = out.tasks.filter((row) => row.good || row.bad || row.quits);
  try {
    const gone = readNote(DELETE_KEY);
    if (gone && (await call('DELETE', JSON.stringify({ code: gone }))).ok) writeNote(DELETE_KEY, null);
    const today = new Date().toISOString().slice(0, 10);
    const use = countsOn() ? firstUseOf(today) : null;
    const code = trailCode();
    const steps = code && out.trail.length ? { code, who, steps: out.trail } : null;
    if (!use && !out.tasks.length && !out.screens.length && !steps) return;
    tasks = new Map();
    screens = new Map();
    trail = [];
    const body = JSON.stringify({ platform: Platform.OS, version: appBuildTag(), use, tasks: out.tasks, screens: out.screens, trail: steps });
    const res = await call('POST', body).catch(() => null);
    if (!res?.ok) retryAt = Date.now() + RETRY_MS;
    if (res?.ok && use) writeNote(DAY_KEY, today);
    // a learner who switched a layer off meanwhile does not get its steps back
    if (!res?.ok && res?.status !== 400 && res?.status !== 413) {
      putBack({ ...(countsOn() ? out : { tasks: [], screens: [] }), trail: trailCode() === code ? out.trail : [] });
    }
    keepUnsent();
  } catch {
    // offline during the delete: everything stays for the next time
  } finally {
    sending = false;
    if (again && Date.now() >= retryAt) void sendSteps();
  }
}

/** Counts the use of this start and from then on sends when the app goes to the background. Returns the stop. */
export function startSteps(): () => void {
  if (!stepsPossible()) return () => {};
  loadUnsent();
  void sendSteps();
  const sub = AppState.addEventListener('change', (next) => {
    if (next === 'background' && !left && screen) {
      left = { at: Date.now(), path: screen.path, task: lastTask };
      noteLeft(1);
      keepUnsent();
      void sendSteps();
    } else if (next === 'active' && left) {
      if (Date.now() - left.at < SHORT_BREAK_MS) noteLeft(-1);
      left = null;
      stepAt = Date.now() - MAX_TASK_SECONDS * 2000; // the task on the screen gets no time
      void sendSteps();
    }
  });
  return () => sub.remove();
}
