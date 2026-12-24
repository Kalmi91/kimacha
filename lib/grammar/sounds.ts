// The sound lessons of Hungarian (data/grammar/sounds-hu.json): the letters with their sounds, and short lessons that all go
// the same way: listen, which one do you hear, read together, build. The recordings are made by scripts/letter-sounds.py.
import course from '@/data/grammar/sounds-hu.json';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { shuffleArray } from '@/lib/shuffle';

export const SOUNDS_PROGRESS_KEY = 'grammar-sounds';
export const PAIR_QUESTIONS = 6;
export const BUILD_QUESTIONS = 4;
export const SCORED_QUESTIONS = PAIR_QUESTIONS + BUILD_QUESTIONS;
const EXTRA_LETTERS = 2;

type Text = { en: string; es: string };
/** `art`: a card id whose picture (data/wordArt.ts) belongs to the word. */
type SoundWord = Text & { art?: string };
type SoundLetter = { ipa: string; hint: Text; words: string[]; mix: string[] };
type SoundPair = { words: string[]; letters: string[] };
export type SoundLesson = {
  id: string;
  title: Text;
  letters: string[];
  tip: Text;
  pairs: SoundPair[];
  /** The steps of a word that is read together: h, hé, hét. The first is a letter, the last is the word. */
  blend: string[][];
  /** Words cut into their letters. */
  build: string[][];
  /** What the sounds are good for: the grammar lesson they lead to. */
  grammar: { topic: string; example: string; text: Text };
};

export const SOUND_WORDS: Record<string, SoundWord> = course.words;
export const SOUND_LETTERS: Record<string, SoundLetter> = course.letters;
export const SOUND_LESSONS: SoundLesson[] = course.lessons;

const VOWEL_PAIRS = ['aá', 'eé', 'ií', 'oó', 'öő', 'uú', 'üű'];
/** The board, seven letters a row: the short vowels, their long pairs under them, then the consonants. */
export const VOWEL_ROWS = [0, 1].map((i) => VOWEL_PAIRS.map((pair) => pair[i]));
export const CONSONANTS = Object.keys(SOUND_LETTERS).filter((letter) => !VOWEL_ROWS.flat().includes(letter));

export const inLang = (text: Text, lang: ContentLang): string => (text as Partial<Record<ContentLang, string>>)[lang] ?? text.en;

export type SoundResult = { right: number; mixed: string[] };
type Row = { itemId: string; data: unknown };

/** The last result of each finished lesson, by lesson id. */
export function soundResults(rows: Row[]): Map<string, SoundResult> {
  return new Map(rows.map((r) => [r.itemId, r.data as SoundResult]));
}

export type LetterState = 'known' | 'mixed' | 'new';

export function letterState(letter: string, results: Map<string, SoundResult>): LetterState {
  if ([...results.values()].some((r) => r.mixed.includes(letter))) return 'mixed';
  return SOUND_LESSONS.some((l) => results.has(l.id) && l.letters.includes(letter)) ? 'known' : 'new';
}

export type SoundStep =
  | { kind: 'listen' }
  | { kind: 'pair'; options: string[]; said: string; letters: string[] }
  | { kind: 'blend'; steps: string[] }
  | { kind: 'build'; parts: string[]; tiles: string[] };

const seed = () => Math.floor(Math.random() * 2 ** 32);
const pick = <T>(from: T[], n: number) => shuffleArray(from, seed()).slice(0, n);

/** One round of a lesson: PAIR_QUESTIONS + BUILD_QUESTIONS scored questions, the rest is not scored. */
export function soundRound(lesson: SoundLesson): SoundStep[] {
  return [
    { kind: 'listen' },
    ...pick(lesson.pairs, PAIR_QUESTIONS).map(({ words, letters }): SoundStep => ({ kind: 'pair', options: words, said: pick(words, 1)[0], letters })),
    ...lesson.blend.map((steps): SoundStep => ({ kind: 'blend', steps })),
    ...pick(lesson.build, BUILD_QUESTIONS).map((parts): SoundStep => {
      const extra = pick(lesson.letters.filter((l) => !parts.includes(l)), EXTRA_LETTERS);
      return { kind: 'build', parts, tiles: shuffleArray([...parts, ...extra], seed()) };
    }),
  ];
}
