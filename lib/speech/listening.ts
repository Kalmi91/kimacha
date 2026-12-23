import greetings from '@/data/listening/greetings-es.json';
import greetingsEn from '@/data/listening/greetings-en.json';
import taxi from '@/data/listening/taxi-es.json';
import lo from '@/data/listening/lo-es.json';
import gustar from '@/data/listening/gustar-es.json';
import taco from '@/data/listening/taco-es.json';
import historia1 from '@/data/listening/historia1-es.json';
import historia2 from '@/data/listening/historia2-es.json';
import historia3 from '@/data/listening/historia3-es.json';
import historia4 from '@/data/listening/historia4-es.json';
import historia5 from '@/data/listening/historia5-es.json';
import carro from '@/data/listening/carro-es.json';
import receta from '@/data/listening/receta-es.json';
import radio from '@/data/listening/radio-es.json';
import maleta from '@/data/listening/maleta-es.json';
import pozole from '@/data/listening/pozole-es.json';
import gerente from '@/data/listening/gerente-es.json';
import testamento from '@/data/listening/testamento-es.json';
import piacHu from '@/data/listening/piac-hu.json';
import alberletHu from '@/data/listening/alberlet-hu.json';
import erkezesHu from '@/data/listening/erkezes-hu.json';
import cafeEn from '@/data/listening/cafe-en.json';
import suitcaseEn from '@/data/listening/suitcase-en.json';
import upstairsEn from '@/data/listening/upstairs-en.json';
import carEn from '@/data/listening/car-en.json';
import speechEn from '@/data/listening/speech-en.json';
import type { PcicTarget } from '@/data/pcic';
import { shuffleArray, shuffleNoFixedPoints } from '@/lib/shuffle';

// The "Greetings: listening" step of the Speak tab: a recording the learner listens to and a matching task (place <-> greeting).
// The content is data (data/listening/greetings-es.json, the pair count is not fixed); this file holds the type, the loader and the
// pure logic of the matching run (seeded shuffle, the reducer, the saved form). No I/O.

export interface ListeningPair {
  place: string;
  greeting: string;
}
export interface ListeningData {
  id: string;
  lang: string;
  level: string;
  /** The length of the recording in seconds (0 = not known). */
  durationSec: number;
  pairs: ListeningPair[];
  /** Multiple-choice comprehension questions (none = the item has only the matching). */
  questions?: ListeningQuestion[];
}
export interface ListeningQuestion {
  id: string;
  q: string;
  options: string[];
  /** The index of the right option in `options`. */
  answer: number;
  /** What a phrase of the question means, per app language: shown under the question once the answers are checked. */
  note?: Record<string, string>;
}

export const GREETINGS: ListeningData = greetings;
export const GREETINGS_EN: ListeningData = greetingsEn;
export const TAXI: ListeningData = taxi;
export const LO: ListeningData = lo;
export const GUSTAR: ListeningData = gustar;
export const TACO: ListeningData = taco;
export const HISTORIA_1: ListeningData = historia1;
export const HISTORIA_2: ListeningData = historia2;
export const HISTORIA_3: ListeningData = historia3;
export const HISTORIA_4: ListeningData = historia4;
export const HISTORIA_5: ListeningData = historia5;
export const CARRO: ListeningData = carro;
export const RECETA: ListeningData = receta;
export const RADIO: ListeningData = radio;
export const MALETA: ListeningData = maleta;
export const POZOLE: ListeningData = pozole;
export const GERENTE: ListeningData = gerente;
export const TESTAMENTO: ListeningData = testamento;
export const PIAC_HU: ListeningData = piacHu;
export const ALBERLET_HU: ListeningData = alberletHu;
export const CAFE_EN: ListeningData = cafeEn;
export const SUITCASE_EN: ListeningData = suitcaseEn;
export const UPSTAIRS_EN: ListeningData = upstairsEn;
export const CAR_EN: ListeningData = carEn;
export const SPEECH_EN: ListeningData = speechEn;
export const ERKEZES_HU: ListeningData = erkezesHu;

/** The listening items of a target language, in the order of the list (empty = that target has none). */
export function listeningItems(target: PcicTarget): ListeningData[] {
  return target === 'es' ? [GREETINGS, TAXI, LO, GUSTAR, TACO, HISTORIA_1, HISTORIA_2, HISTORIA_3, HISTORIA_4, HISTORIA_5, MALETA, CARRO, POZOLE, RECETA, GERENTE, RADIO, TESTAMENTO] : target === 'en' ? [GREETINGS_EN, CAFE_EN, SUITCASE_EN, UPSTAIRS_EN, CAR_EN, SPEECH_EN] : target === 'hu' ? [PIAC_HU, ALBERLET_HU, ERKEZES_HU] : [];
}

/** The title of a listening item (the greetings are the default). */
export function listenTitle(
  id: string,
  sx: { taxiTitle: string; loTitle: string; gustarTitle: string; tacoTitle: string; historia1Title: string; historia2Title: string; historia3Title: string; historia4Title: string; historia5Title: string; greetTitle: string; piacTitle?: string; alberletTitle?: string; erkezesTitle?: string; carroTitle?: string; recetaTitle?: string; radioTitle?: string; maletaTitle?: string; pozoleTitle?: string; gerenteTitle?: string; testamentoTitle?: string; cafeTitle?: string; suitcaseTitle?: string; upstairsTitle?: string; carTitle?: string; speechTitle?: string },
): string {
  if (id === 'hu-piac' && sx.piacTitle) return sx.piacTitle;
  if (id === 'hu-alberlet' && sx.alberletTitle) return sx.alberletTitle;
  if (id === 'hu-erkezes' && sx.erkezesTitle) return sx.erkezesTitle;
  if (id === 'es-carro' && sx.carroTitle) return sx.carroTitle;
  if (id === 'es-receta' && sx.recetaTitle) return sx.recetaTitle;
  if (id === 'es-radio' && sx.radioTitle) return sx.radioTitle;
  if (id === 'es-maleta' && sx.maletaTitle) return sx.maletaTitle;
  if (id === 'es-pozole' && sx.pozoleTitle) return sx.pozoleTitle;
  if (id === 'es-gerente' && sx.gerenteTitle) return sx.gerenteTitle;
  if (id === 'es-testamento' && sx.testamentoTitle) return sx.testamentoTitle;
  if (id === 'en-cafe' && sx.cafeTitle) return sx.cafeTitle;
  if (id === 'en-suitcase' && sx.suitcaseTitle) return sx.suitcaseTitle;
  if (id === 'en-upstairs' && sx.upstairsTitle) return sx.upstairsTitle;
  if (id === 'en-car' && sx.carTitle) return sx.carTitle;
  if (id === 'en-speech' && sx.speechTitle) return sx.speechTitle;
  return id === 'es-taxi'
    ? sx.taxiTitle
    : id === 'es-lo'
      ? sx.loTitle
      : id === 'es-gustar'
        ? sx.gustarTitle
        : id === 'es-taco'
          ? sx.tacoTitle
          : id === 'es-historia-1'
            ? sx.historia1Title
            : id === 'es-historia-2'
              ? sx.historia2Title
              : id === 'es-historia-3'
                ? sx.historia3Title
                : id === 'es-historia-4'
                  ? sx.historia4Title
                  : id === 'es-historia-5'
                    ? sx.historia5Title
                    : sx.greetTitle;
}

/** The teaser of a listening item (the greetings are the default, English has its own). */
export function listenTeaser(
  id: string,
  target: PcicTarget,
  sx: {
    taxiTeaser: string;
    loTeaser: string;
    gustarTeaser: string;
    tacoTeaser: string;
    historia1Teaser: string;
    historia2Teaser: string;
    historia3Teaser: string;
    historia4Teaser: string;
    historia5Teaser: string;
    piacTeaser?: string;
    alberletTeaser?: string;
    erkezesTeaser?: string;
    carroTeaser?: string;
    recetaTeaser?: string;
    radioTeaser?: string;
    maletaTeaser?: string;
    pozoleTeaser?: string;
    gerenteTeaser?: string;
    testamentoTeaser?: string;
    cafeTeaser?: string;
    suitcaseTeaser?: string;
    upstairsTeaser?: string;
    carTeaser?: string;
    speechTeaser?: string;
    greetTeaser: string;
    greetTeaserEn: string;
  },
): string {
  if (id === 'hu-piac' && sx.piacTeaser) return sx.piacTeaser;
  if (id === 'hu-alberlet' && sx.alberletTeaser) return sx.alberletTeaser;
  if (id === 'hu-erkezes' && sx.erkezesTeaser) return sx.erkezesTeaser;
  if (id === 'es-carro' && sx.carroTeaser) return sx.carroTeaser;
  if (id === 'es-receta' && sx.recetaTeaser) return sx.recetaTeaser;
  if (id === 'es-radio' && sx.radioTeaser) return sx.radioTeaser;
  if (id === 'es-maleta' && sx.maletaTeaser) return sx.maletaTeaser;
  if (id === 'es-pozole' && sx.pozoleTeaser) return sx.pozoleTeaser;
  if (id === 'es-gerente' && sx.gerenteTeaser) return sx.gerenteTeaser;
  if (id === 'es-testamento' && sx.testamentoTeaser) return sx.testamentoTeaser;
  if (id === 'en-cafe' && sx.cafeTeaser) return sx.cafeTeaser;
  if (id === 'en-suitcase' && sx.suitcaseTeaser) return sx.suitcaseTeaser;
  if (id === 'en-upstairs' && sx.upstairsTeaser) return sx.upstairsTeaser;
  if (id === 'en-car' && sx.carTeaser) return sx.carTeaser;
  if (id === 'en-speech' && sx.speechTeaser) return sx.speechTeaser;
  return id === 'es-taxi'
    ? sx.taxiTeaser
    : id === 'es-lo'
      ? sx.loTeaser
      : id === 'es-gustar'
        ? sx.gustarTeaser
        : id === 'es-taco'
          ? sx.tacoTeaser
          : id === 'es-historia-1'
            ? sx.historia1Teaser
            : id === 'es-historia-2'
              ? sx.historia2Teaser
              : id === 'es-historia-3'
                ? sx.historia3Teaser
                : id === 'es-historia-4'
                  ? sx.historia4Teaser
                  : id === 'es-historia-5'
                    ? sx.historia5Teaser
                    : target === 'en'
                      ? sx.greetTeaserEn
                      : sx.greetTeaser;
}

/** The `game_progress` game of the finished listening steps (the item is the data id). */
export const LISTENING_PROGRESS_KEY = 'speech-listening';
export const LISTENING_RATE_KEY = 'speech-listen-rate';
export const LISTENING_RUN_KEY = 'speech-listen-run';
/** The resume key of the saved run per item (the two greetings keep their original keys, so saved runs still work). */
export const runKeyFor = (item: ListeningData): string =>
  item.id === 'es-greetings' ? LISTENING_RUN_KEY : item.id === 'en-greetings' ? `${LISTENING_RUN_KEY}-en` : `${LISTENING_RUN_KEY}-${item.id}`;
/** The resume key of the saved questions run of an item. */
export const quizKeyFor = (item: ListeningData): string => `speech-listen-quiz-${item.id}`;

export const RATES: readonly number[] = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5];
export const DEFAULT_RATE = 1;

export const parseRate = (x: unknown): number => (typeof x === 'number' && RATES.includes(x) ? x : DEFAULT_RATE);

/** m:ss of a number of seconds (negative and non-numbers are 0:00). */
export function clock(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The pair indexes in the order of the right column: seeded, and with more than one pair never every pair next to its place. */
export function rightOrder(n: number, seed: number): number[] {
  return shuffleNoFixedPoints(n, seed);
}

export interface MatchRun {
  seed: number;
  /** The pair indexes matched so far, in the order they were matched. */
  matched: number[];
  mistakes: number;
}

export const newRun = (seed: number): MatchRun => ({ seed, matched: [], mistakes: 0 });

/** Place `left` and greeting `right` (both pair indexes) tapped together: the same index is a match, anything else a mistake. */
export function pick(run: MatchRun, left: number, right: number): { run: MatchRun; correct: boolean } {
  if (run.matched.includes(left) || run.matched.includes(right)) return { run, correct: false };
  if (left === right) return { run: { ...run, matched: [...run.matched, left] }, correct: true };
  return { run: { ...run, mistakes: run.mistakes + 1 }, correct: false };
}

export const isComplete = (run: MatchRun, n: number): boolean => n > 0 && run.matched.length >= n;

export const serializeRun = (run: MatchRun): MatchRun => ({ seed: run.seed, matched: [...run.matched], mistakes: run.mistakes });

/** A saved run back, or null when it is not one of this data (wrong shape, an index out of range, a pair twice). */
export function parseRun(raw: unknown, n: number): MatchRun | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<MatchRun>;
  if (!Number.isInteger(r.seed) || !Number.isInteger(r.mistakes) || (r.mistakes as number) < 0 || !Array.isArray(r.matched)) return null;
  const ok = r.matched.every((i) => Number.isInteger(i) && i >= 0 && i < n) && new Set(r.matched).size === r.matched.length;
  return ok ? { seed: r.seed as number, matched: [...r.matched], mistakes: r.mistakes as number } : null;
}

export interface QuizRun {
  seed: number;
  /** Per question: the chosen option index (in the data `options`), -1 = not answered. */
  answers: number[];
  /** The XP the right answers of this run paid (kept with the run, so a re-entry shows the whole sum). */
  earned: number;
  /** The run was graded with the check button; the answers are locked then. */
  checked: boolean;
}

export const newQuiz = (count: number, seed: number): QuizRun => ({
  seed,
  answers: Array.from({ length: count }, () => -1),
  earned: 0,
  checked: false,
});

/** The display order of the options of a question (indexes into `options`): seeded, stable for the same seed. */
export function optionOrder(questionIndex: number, optionCount: number, seed: number): number[] {
  return shuffleArray(Array.from({ length: optionCount }, (_, i) => i), seed + questionIndex * 7919);
}

/** Marks option `option` for question `questionIndex` (a re-pick replaces the earlier mark); a checked run, the same option or an index out of range changes nothing. */
export function answerQuiz(run: QuizRun, questionIndex: number, option: number): QuizRun {
  if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= run.answers.length) return run;
  if (run.checked || !Number.isInteger(option) || option < 0 || run.answers[questionIndex] === option) return run;
  return { ...run, answers: run.answers.map((a, i) => (i === questionIndex ? option : a)) };
}

/** Every question has a mark (not graded yet). */
export const quizAllMarked = (run: QuizRun): boolean => run.answers.length > 0 && run.answers.every((a) => a >= 0);

/** The run is graded (and every question was marked). */
export const quizComplete = (run: QuizRun): boolean => run.checked && quizAllMarked(run);

/** Grades the run with the check button: needs every question marked; a checked or incomplete run is returned unchanged. */
export function checkQuiz(run: QuizRun): QuizRun {
  if (run.checked || !quizAllMarked(run)) return run;
  return { ...run, checked: true };
}

/** How many questions are answered right. */
export const quizRight = (run: QuizRun, questions: readonly ListeningQuestion[]): number =>
  questions.filter((q, i) => run.answers[i] === q.answer).length;

export const serializeQuiz = (run: QuizRun): QuizRun => ({ seed: run.seed, answers: [...run.answers], earned: run.earned, checked: run.checked });

/** A saved questions run back, or null when it is not one of these questions (wrong shape, wrong length, an option out of range). */
export function parseQuiz(raw: unknown, questions: readonly ListeningQuestion[]): QuizRun | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<QuizRun>;
  if (!Number.isInteger(r.seed) || !Array.isArray(r.answers) || r.answers.length !== questions.length) return null;
  const ok = r.answers.every((a, i) => Number.isInteger(a) && a >= -1 && a < questions[i].options.length);
  const earned = typeof r.earned === 'number' && Number.isFinite(r.earned) && r.earned >= 0 ? r.earned : 0;
  // A legacy row without the flag was graded per tap: it counts as checked when every question has an answer.
  const checked = 'checked' in r ? r.checked === true : r.answers.every((a) => a >= 0);
  return ok ? { seed: r.seed as number, answers: [...r.answers], earned, checked } : null;
}

/** Every part the item has is finished: all pairs matched (if it has pairs) and all questions answered (if it has questions). */
export function itemComplete(item: ListeningData, matchRun: MatchRun, quizRun: QuizRun): boolean {
  const questions = item.questions ?? [];
  if (item.pairs.length === 0 && questions.length === 0) return false;
  return (item.pairs.length === 0 || isComplete(matchRun, item.pairs.length)) && (questions.length === 0 || quizComplete(quizRun));
}
