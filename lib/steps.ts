// Where learners get stuck (server: cloud/steps.ts). Two layers:
//   - counts, from everyone: which screen was opened, which task was right or wrong, where the app was left. Only sums go out, nothing
//     in them tells which ones belong to one learner. A switch in Settings turns it off.
//   - the trail, only after a yes (components/StepsSheet.tsx): the same steps in order, under a random code.
// Never goes out: a name, an account, what the learner typed. The Google Play build and a development build send nothing.
import { AppState, Platform } from 'react-native';

import { appBuildTag } from './appBuild';
import { NATIVE_BASE_URL } from './cloud/origin';
import { clearFlag, isFlagSet, readNote, setFlag, writeNote } from './onceFlag';
import { selfUpdateAvailable } from './selfUpdate';

export type StepPlace = 'screen' | 'words' | 'grammar' | 'sentences' | 'listening' | 'exam';
/** [place, item, right answers (for a screen: openings), wrong answers, times the app was left here] */
type Count = [StepPlace, string, number, number, number];
/** [epoch second, place, item, what happened: o opened, r right, w wrong, l left, b back again soon] */
type TrailStep = [number, StepPlace, string, 'o' | 'r' | 'w' | 'l' | 'b'];

const OFF_KEY = 'kimacha.steps.off';
const DAY_KEY = 'kimacha.steps.day'; // the last UTC day this device was counted on
const CODE_KEY = 'kimacha.steps.code'; // the trail's code, or NO
const UNSENT_KEY = 'kimacha.steps.unsent';
const DELETE_KEY = 'kimacha.steps.delete'; // a code whose steps the server still has to delete
const NO = 'no';
// The limits of cloud/steps.ts; what is over them is not kept.
const MAX_COUNTS = 250;
const MAX_TRAIL = 300;
const ITEM_MAX = 60;
const SEND_AT = 150; // a long session sends this many without waiting for the background
const RETRY_MS = 60_000;
// A look at another app is not leaving.
const SHORT_BREAK_MS = 30 * 60 * 1000;

let counts = new Map<string, Count>();
let trail: TrailStep[] = [];
let screen: string | null = null;
let lastAnswer: [StepPlace, string] | null = null; // on this screen
let left: { at: number; rows: [StepPlace, string][] } | null = null;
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
  counts = new Map();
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

function add(place: StepPlace, rawItem: string, what: TrailStep[3]): void {
  const item = rawItem.replace(/\s+/g, ' ').trim().slice(0, ITEM_MAX);
  if (!item) return;
  if (countsOn()) {
    const key = `${place}|${item}`;
    const row = counts.get(key) ?? [place, item, 0, 0, 0];
    if (what === 'o' || what === 'r') row[2] += 1;
    else if (what === 'w') row[3] += 1;
    else row[4] += what === 'l' ? 1 : -1;
    if (counts.has(key) || counts.size < MAX_COUNTS) counts.set(key, row);
  }
  if (trailCode() && trail.length < MAX_TRAIL) trail.push([Math.floor(Date.now() / 1000), place, item, what]);
  if ((counts.size >= SEND_AT || trail.length >= SEND_AT) && Date.now() >= retryAt) void sendSteps();
}

/** `path`: the route without its query, so topic ids are in it and nothing the learner wrote. */
export function noteScreen(path: string): void {
  if (path === screen) return;
  screen = path;
  lastAnswer = null;
  add('screen', path, 'o');
}

/** `item`: the id of the task or the word itself, never what the learner typed. */
export function noteAnswer(place: Exclude<StepPlace, 'screen'>, item: string, right: boolean): void {
  lastAnswer = [place, item];
  add(place, item, right ? 'r' : 'w');
}

/** An undone answer, as long as it has not gone out. */
export function takeBackAnswer(place: Exclude<StepPlace, 'screen'>, item: string, right: boolean): void {
  const row = counts.get(`${place}|${item}`);
  const n = right ? 2 : 3;
  if (row && row[n] > 0) row[n] -= 1;
  const last = trail[trail.length - 1];
  if (last && last[1] === place && last[2] === item && last[3] === (right ? 'r' : 'w')) trail.pop();
}

const weekOf = (day: string): number => Math.floor((Date.parse(day) / 86_400_000 + 3) / 7); // weeks start on Monday

/** What the first use of a UTC day adds to the numbers of active devices; null when today is counted already. */
function firstUseOf(today: string): { first: boolean; week: boolean; month: boolean } | null {
  const last = readNote(DAY_KEY);
  if (last !== null && last >= today) return null;
  return { first: last === null, week: last === null || weekOf(last) !== weekOf(today), month: last?.slice(0, 7) !== today.slice(0, 7) };
}

function keepUnsent(): void {
  const rows = [...counts.values()];
  writeNote(UNSENT_KEY, rows.length || trail.length ? JSON.stringify({ counts: rows, trail }) : null);
}

function loadUnsent(): void {
  try {
    const kept = JSON.parse(readNote(UNSENT_KEY) ?? 'null') as { counts: Count[]; trail: TrailStep[] } | null;
    if (kept) putBack(kept.counts, kept.trail);
  } catch {
    // unreadable: these steps are lost
  }
}

function putBack(rows: Count[], steps: TrailStep[]): void {
  for (const row of rows) {
    const now = counts.get(`${row[0]}|${row[1]}`);
    if (now) for (const n of [2, 3, 4] as const) now[n] += row[n];
    else if (counts.size < MAX_COUNTS) counts.set(`${row[0]}|${row[1]}`, row);
  }
  trail = [...steps, ...trail].slice(0, MAX_TRAIL);
}

const call = (method: 'POST' | 'DELETE', body: unknown): Promise<Response> =>
  fetch((Platform.OS === 'web' ? '' : NATIVE_BASE_URL) + '/api/steps', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true, // the learner may be closing the page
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
  const rows = [...counts.values()].filter((row) => row[2] || row[3] || row[4]);
  const steps = trail;
  try {
    const gone = readNote(DELETE_KEY);
    if (gone && (await call('DELETE', { code: gone })).ok) writeNote(DELETE_KEY, null);
    const today = new Date().toISOString().slice(0, 10);
    const use = countsOn() ? firstUseOf(today) : null;
    const code = trailCode();
    if (!use && !rows.length && !(code && steps.length)) return;
    counts = new Map();
    trail = [];
    const body = { platform: Platform.OS, version: appBuildTag(), use, counts: rows, trail: code && steps.length ? { code, steps } : null };
    const res = await call('POST', body).catch(() => null);
    if (!res?.ok) retryAt = Date.now() + RETRY_MS;
    if (res?.ok && use) writeNote(DAY_KEY, today);
    // a learner who switched a layer off meanwhile does not get its steps back
    if (!res?.ok && res?.status !== 400 && res?.status !== 413) putBack(countsOn() ? rows : [], trailCode() === code ? steps : []);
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
    if (next === 'background' && !left && screen !== null) {
      left = { at: Date.now(), rows: [['screen', screen], ...(lastAnswer ? [lastAnswer] : [])] };
      for (const [place, item] of left.rows) add(place, item, 'l');
      keepUnsent();
      void sendSteps();
    } else if (next === 'active' && left) {
      if (Date.now() - left.at < SHORT_BREAK_MS) for (const [place, item] of left.rows) add(place, item, 'b');
      left = null;
      void sendSteps();
    }
  });
  return () => sub.remove();
}
