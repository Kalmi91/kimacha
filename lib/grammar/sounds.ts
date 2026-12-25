// The sound lessons of Hungarian (data/grammar/sounds-hu.json): the letters with their sounds, and short lessons that all go
// the same way: listen, which one do you hear, read together, build. The recordings are made by scripts/letter-sounds.py.
import course from '@/data/grammar/sounds-hu.json';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { letterKey, wordKey } from '@/lib/letterSound';
import { shuffleArray } from '@/lib/shuffle';

export const SOUNDS_PROGRESS_KEY = 'grammar-sounds';
export const PAIR_QUESTIONS = 6;
export const BUILD_QUESTIONS = 4;
export const SCORED_QUESTIONS = PAIR_QUESTIONS + BUILD_QUESTIONS;
const EXTRA_LETTERS = 2;

type Text = { en: string; es: string };
/** `art`: a card id whose picture (data/wordArt.ts) belongs to the word. */
type SoundWord = Text & { art?: string };
type SoundSign = { ipa: string; hint: Text; words: string[] };
type SoundLetter = SoundSign & { mix: string[] };
type SoundPair = { words: string[]; letters: string[] };
export type SoundLesson = {
  id: string;
  title: Text;
  /** What it teaches: letters of the board, or spellings (SOUND_SPELLINGS). */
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
/** Two or more letters that are said as one sound and are not on the board: a long consonant (ggy), or t and j that meet (tj).
 * `like`: the letter it sounds like. */
export const SOUND_SPELLINGS: Record<string, SoundSign & { like: string }> = course.spellings;
export const SOUND_LESSONS: SoundLesson[] = course.lessons;

export const soundSign = (sign: string): SoundSign => SOUND_LETTERS[sign] ?? SOUND_SPELLINGS[sign];
const likeLetter = (sign: string) => SOUND_SPELLINGS[sign]?.like ?? sign;
/** What a sign plays when it is taught: a letter its sound, a spelling a word with it. */
export const signKey = (sign: string) => (sign in SOUND_SPELLINGS ? wordKey(SOUND_SPELLINGS[sign].words[0]) : letterKey(sign));
/** What a sign plays inside a word that is being built. */
export const partKey = (sign: string) => letterKey(likeLetter(sign));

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
      // the letter a spelling sounds like is the best wrong tile; a letter that sounds the same (j and ly) would be unfair
      const like = parts.filter((part) => part in SOUND_SPELLINGS).map(likeLetter);
      const sounds = parts.map((part) => soundSign(part).ipa);
      const others = lesson.letters.filter((l) => !sounds.includes(soundSign(l).ipa));
      const extra = [...like, ...pick(others, EXTRA_LETTERS)].slice(0, EXTRA_LETTERS);
      return { kind: 'build', parts, tiles: shuffleArray([...parts, ...extra], seed()) };
    }),
  ];
}
