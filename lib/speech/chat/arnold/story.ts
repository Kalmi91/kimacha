import { BEATS, STARTS, type StoryBeat, type StoryCounts } from './beats';

// The thread of Arnold's life with one learner: pure logic, the caller passes the time and the seed. It moves on by days on which
// the learner wrote, by what they asked, by their encouragement and their advice. The model only says what happened in the last
// message (StoryMove) and gets only the open piece, so it cannot run ahead.
export interface StoryMove { asked: boolean; cheered: boolean; mocked: boolean; told: boolean; choice: string; advice: string }
export interface StoryState {
  v: 1;
  seed: number;
  /** When the learner first met him. */
  first: number;
  /** Days on which the learner wrote, and the last of them. */
  days: number;
  lastDay: string;
  asked: number;
  askedDay: string;
  cheered: number;
  cheeredDay: string;
  /** The open piece ('' = ordinary days), the day it opened and the learner's days then. */
  open: string;
  openDay: string;
  openDays: number;
  told: boolean;
  choice: string;
  /** Finished pieces with the learner's choice ('' = none); `id+` = what came of it was told. */
  done: Record<string, string>;
  advice: string[];
}

const START = 'start';
const MAX_ADVICE = 5;
const DAY_MS = 86400000;
const beatOf = (id: string): StoryBeat | undefined => BEATS.find((b) => b.id === id);

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// whole calendar days, so 14 days are 14 days at any hour (and over a clock change)
function daysBetween(a: number, b: number): number {
  const mid = (t: number) => new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate()).getTime();
  return Math.round((mid(b) - mid(a)) / DAY_MS);
}

export const newStory = (seed: number, now: number): StoryState => ({
  v: 1, seed: Math.abs(Math.floor(seed)) % STARTS.length, first: now, days: 0, lastDay: '', asked: 0, askedDay: '', cheered: 0, cheeredDay: '',
  open: START, openDay: dayKey(now), openDays: 0, told: false, choice: '', done: {}, advice: [],
});

/** The learner wrote: a new day counts once. */
export function talked(s: StoryState, now: number): StoryState {
  const day = dayKey(now);
  return s.lastDay === day ? s : { ...s, days: s.days + 1, lastDay: day };
}

// Over when it was told and its question answered; a question nobody answers is dropped after two more days, and so is a piece
// nobody wanted to hear (it stays untold and may come back).
function settled(s: StoryState): boolean {
  if (!s.open || s.open === START) return true;
  const waited = s.days - s.openDays >= 3;
  return s.told && (!beatOf(s.open)?.options || s.choice !== '') ? true : waited;
}

/** On a later day than the open piece: closes it if it is over, and opens the next one. */
export function advance(s: StoryState, now: number): StoryState {
  const day = dayKey(now);
  if (s.openDay === day || s.days <= s.openDays || !settled(s)) return s;
  const done = { ...s.done };
  const after = s.open.endsWith('+');
  let next = '';
  if (after || (s.open && s.open !== START && s.told)) done[s.open] = s.choice;
  const choice = done[s.open];
  const beat = beatOf(s.open);
  if (choice && beat?.options && !beat.hold) next = `${s.open}+`;
  const counts: StoryCounts = { days: s.days, age: daysBetween(s.first, now), asked: s.asked, cheered: s.cheered, done };
  // one left untold waits for its turn behind all the others
  const from = s.open && !(s.open in done) ? BEATS.findIndex((b) => b.id === s.open) + 1 : 0;
  if (!next) next = [...BEATS.slice(from), ...BEATS.slice(0, from)].find((b) => !(b.id in done) && b.needs(counts))?.id ?? '';
  return { ...s, done, open: next, openDay: day, openDays: s.days, told: false, choice: '' };
}

/** What the learner did in the last message. Asking and cheering count once a day, so it takes days, not messages. */
export function applyMove(s: StoryState, m: StoryMove, now: number): StoryState {
  const day = dayKey(now);
  const next = { ...s };
  if (m.asked && s.askedDay !== day) Object.assign(next, { asked: s.asked + 1, askedDay: day });
  if ((m.cheered || m.mocked) && s.cheeredDay !== day) Object.assign(next, { cheered: Math.max(0, s.cheered + (m.mocked ? -1 : 1)), cheeredDay: day });
  const options = beatOf(s.open)?.options;
  if (m.choice && options && m.choice in options) next.choice = m.choice; // the last word of the day counts
  if (m.told || next.choice) next.told = true;
  const advice = m.advice.trim().slice(0, 100);
  if (advice && !s.advice.includes(advice)) next.advice = [...s.advice, advice].slice(-MAX_ADVICE);
  return next;
}

/** His own first message on the day a piece opens. */
export const storyOpener = (s: StoryState): string | undefined => beatOf(s.open)?.opener;

function growth(s: StoryState): string {
  const n = Object.keys(s.done).filter((k) => !k.endsWith('+')).length;
  if (n < 3) return 'very shy, a little unsure what this friend thinks of him';
  if (n < 6) return 'more open with this friend, laughs at himself, still unsure with others';
  return 'calmer, trusts this friend, tells things without being asked; still shy with new people, and the slow progress hurts less';
}

/** The story part of the prompt: only what is open and what has happened. */
export function storyLines(s: StoryState): string[] {
  const from = s.open.endsWith('+') ? beatOf(s.open.slice(0, -1)) : undefined;
  const beat = beatOf(s.open);
  let now = 'nothing new, ordinary days: small things of today that follow from what already happened.';
  if (s.open === START) now = `getting to know each other. ${STARTS[s.seed]} Of love he says nothing yet.`;
  else if (from) now = `what came of the friend's advice; he tells it early, as news. ${from.options?.[s.done[from.id]]?.after ?? ''}`;
  else if (beat) now = typeof beat.text === 'function' ? beat.text(s.done) : beat.text;
  const lines = [`Today he is: ${growth(s)}.`, `Story now: ${now}`];
  if (beat?.ask && beat.options) {
    lines.push(`Question for the friend: ${beat.ask} Options (id = meaning): ${Object.entries(beat.options).map(([id, o]) => `${id} = ${o.means}`).join('; ')}.`);
    if (s.choice) lines.push(`The friend already advised: ${s.choice}. He has not done it yet, and does not ask again.`);
  }
  const past = [STARTS[s.seed]];
  for (const b of BEATS) {
    if (!(b.id in s.done)) continue;
    past.push(b.past);
    const o = b.options?.[s.done[b.id]];
    if (o && (b.hold || `${b.id}+` in s.done)) past.push(o.past);
  }
  if (s.open !== START) lines.push(`Already happened: ${past.join(' ')}`);
  if (s.advice.length) lines.push(`Advice this friend gave him: ${s.advice.join('; ')}.`);
  return lines;
}
