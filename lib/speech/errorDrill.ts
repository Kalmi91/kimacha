// The speech drill from "Mis errores" (Speak tab): one topic, one new word at a time. The learner sees the
// word and its meaning and hears it, sees and hears the model sentence and repeats it (`repeat`: compared with the model sentence), then
// the model is hidden and the sentence is said again from memory (`own`: right if it matches ANY listed answer). A wrong try gets the
// item's prewritten Spanish hint and "Repítelo"; after MAX_TRIES wrong tries on the own turn the answer is shown (`shown`) and Next moves
// on; right is "Bien." (`right`). Only the listed answers are judged, a free sentence is not. Pure logic, no I/O: the screen is
// components/speech/SpeechDrill.tsx, the data is loaded by lib/speech/errorDrillData.ts only when that screen opens; what is said is
// checked by lib/practice/situationMatch.ts. No SRS writes, no XP.

import type { Lang } from '@/lib/languagePair';
import { matchSpoken, type SpokenMatch } from '@/lib/practice/situationMatch';
import { MAX_TRIES, type AnswerMode } from '@/lib/speech/stories';

export { MAX_TRIES };

/** Resume store key of the open drill run. */
export const DRILL_RESUME_KEY = 'speech-error-drill';

/** The learner's languages the drill has meanings for: the card is offered only to these, so the data need not be read to decide. */
export const DRILL_SOURCES: readonly Lang[] = ['en', 'hu', 'de'];

export interface DrillItem {
  id: string;
  /** The new word with its article, in Spanish. */
  word: string;
  /** What it means, per learner language. */
  meaning: Partial<Record<Lang, string>>;
  /** The right sentences; the first is the model the learner repeats. */
  answers: string[];
  /** A short prewritten Spanish tip shown after a wrong own try. */
  hint: string;
}

export interface Drill {
  id: string;
  target: 'es';
  /** The topic, in Spanish. */
  title: string;
  items: DrillItem[];
}

/** `repeat` the model is on screen, `own` it is hidden, `right` answered ("Bien."), `shown` given up (the answer is on screen). */
export type DrillStep = 'repeat' | 'own' | 'right' | 'shown';
const STEPS: readonly DrillStep[] = ['repeat', 'own', 'right', 'shown'];

export interface DrillRun {
  /** The drill (topic) id. */
  id: string;
  mode: AnswerMode;
  /** The item on screen; after the last one `done`. */
  index: number;
  step: DrillStep;
  /** Wrong tries on the current step. */
  tries: number;
  /** Items answered right on the own turn at the first try. */
  firstTry: number;
  done: boolean;
}

/** A fresh run of the drill. */
export function startDrill(drill: Drill, mode: AnswerMode): DrillRun {
  return { id: drill.id, mode, index: 0, step: 'repeat', tries: 0, firstTry: 0, done: drill.items.length === 0 };
}

/** The item on screen. */
export const currentItem = (drill: Drill, run: Pick<DrillRun, 'index'>): DrillItem => drill.items[Math.min(run.index, drill.items.length - 1)];

/** What was said, judged: the repeat step against the model sentence, the own turn against every listed answer (its red words come from the closest one). */
export function judgeDrill(item: DrillItem, step: 'repeat' | 'own', said: string, { strictAccents = false }: { strictAccents?: boolean }): SpokenMatch {
  return matchSpoken(said, step === 'repeat' ? [item.answers[0]] : item.answers, { lang: 'es', strictAccents });
}

const nextItem = (run: DrillRun, drill: Drill, point: boolean): DrillRun => {
  const index = run.index + 1;
  return { ...run, index, step: 'repeat', tries: 0, firstTry: run.firstTry + (point ? 1 : 0), done: index >= drill.items.length };
};

/**
 * The learner's try on the repeat or own step. Right: repeat leads to the own turn, the own turn to "Bien." (a point when it was the first
 * try). Wrong: one more try; the second wrong try on the own turn shows the answer.
 */
export function answerDrill(run: DrillRun, _drill: Drill, right: boolean): DrillRun {
  if (run.done || (run.step !== 'repeat' && run.step !== 'own')) return run;
  if (right) return run.step === 'repeat' ? { ...run, step: 'own', tries: 0 } : { ...run, step: 'right', firstTry: run.firstTry + (run.tries === 0 ? 1 : 0) };
  const tries = run.tries + 1;
  return run.step === 'own' && tries >= MAX_TRIES ? { ...run, step: 'shown', tries } : { ...run, tries };
}

/** Next: from "Bien." or the shown answer to the next item (no point for a shown one); from a repeat that went wrong twice to the own turn. */
export function continueDrill(run: DrillRun, drill: Drill): DrillRun {
  if (run.done) return run;
  if (run.step === 'right' || run.step === 'shown') return nextItem(run, drill, false);
  if (run.step === 'repeat' && run.tries >= MAX_TRIES) return { ...run, step: 'own', tries: 0 };
  return run;
}

/** Skip: the item is left without a point. */
export function skipDrill(run: DrillRun, drill: Drill): DrillRun {
  return run.done ? run : nextItem(run, drill, false);
}

/** How the learner answers: the run changes, nothing else does. */
export function setDrillMode(run: DrillRun, mode: AnswerMode): DrillRun {
  return run.mode === mode ? run : { ...run, mode };
}

/** What goes into the resume store. */
export function savedDrillRun(run: DrillRun): unknown {
  return { v: 1, ...run };
}

const isCount = (x: unknown, max = Infinity): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;

/** A saved run back, or null when it is broken, finished, of another drill or does not fit this one. */
export function parseDrillRun(raw: unknown, drill: Drill): DrillRun | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || r.id !== drill.id || (r.mode !== 'voice' && r.mode !== 'type') || r.done !== false) return null;
  if (!isCount(r.index, drill.items.length - 1) || !isCount(r.tries, MAX_TRIES) || !isCount(r.firstTry, r.index + 1)) return null;
  if (!STEPS.includes(r.step as DrillStep)) return null;
  return { id: drill.id, mode: r.mode, index: r.index, step: r.step as DrillStep, tries: r.tries, firstTry: r.firstTry, done: false };
}
