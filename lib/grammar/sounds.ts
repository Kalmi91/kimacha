// The sound lessons of a course (data/grammar/sounds-<lang>.json): the letters with their sounds, and short lessons that all go
// the same way: listen, which one do you hear, read together, build. The recordings are made by scripts/letter-sounds.py.
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import type { Lang } from '@/lib/languagePair';
import { shuffleArray } from '@/lib/shuffle';

export const PAIR_QUESTIONS = 6;
export const BUILD_QUESTIONS = 4;
export const SCORED_QUESTIONS = PAIR_QUESTIONS + BUILD_QUESTIONS;
const EXTRA_LETTERS = 2;

/** In the languages that the course can be learned from. */
type Text = Partial<Record<ContentLang, string>>;
/** `art`: a card id whose picture (data/wordArt.ts) belongs to the word. */
type SoundWord = Text & { art?: string };
type SoundSign = { ipa: string; hint: Text; words: string[] };
type SoundLetter = SoundSign & {
  mix: string[];
  /** Letters that sound the same, so nobody can tell them apart by ear. */
  same?: string[];
  /** The word that is played for a letter that has no sound alone (a silent h). */
  say?: string;
};
type SoundPair = { words: string[]; letters: string[] };
export type SoundLesson = {
  id: string;
  title: Text;
  /** What it teaches: letters of the board, or spellings. */
  letters: string[];
  tip: Text;
  pairs: SoundPair[];
  /** The steps of a word that is read together: h, hé, hét. The first is a letter, the last is the word. */
  blend: string[][];
  /** Words cut into their letters (see soundWord). */
  build: string[][];
  /** What the sounds are good for: the grammar lesson they lead to. */
  grammar: { topic: string; example: string; text: Text };
};

export type SoundCourse = {
  /** The rows of vowels on the board; every other letter stands under them. */
  vowels: string[][];
  words: Record<string, SoundWord>;
  letters: Record<string, SoundLetter>;
  /** Two or more letters that are said as one sound and are not on the board: a long consonant (ggy), or t and j that meet (tj).
   * `like`: the letter it sounds like. */
  spellings?: Record<string, SoundSign & { like: string }>;
  lessons: SoundLesson[];
};

const COURSES: Record<Lang, () => SoundCourse> = {
  hu: () => require('@/data/grammar/sounds-hu.json'),
  es: () => require('@/data/grammar/sounds-es.json'),
  de: () => require('@/data/grammar/sounds-de.json'),
  en: () => require('@/data/grammar/sounds-en.json'),
};

export const soundCourse = (lang: Lang): SoundCourse => COURSES[lang]();

export const soundsProgressKey = (lang: Lang): string => (lang === 'hu' ? 'grammar-sounds' : `grammar-sounds-${lang}`);

export function consonantsOf({ vowels, letters }: SoundCourse): string[] {
  const onTop = new Set(vowels.flat());
  return Object.keys(letters).filter((letter) => !onTop.has(letter));
}

/** The word that its letters make up. The e of "a_e" stands after the next letter: c, a_e, k is cake. */
export const soundWord = (parts: string[]): string => parts.join('').replace(/([a-z])_e(.)/, '$1$2e');

/** A part of a word as the letter it is: German nouns start with a capital. */
export const letterOf = (part: string): string => part.toLowerCase();

export const soundSign = ({ letters, spellings }: SoundCourse, sign: string): SoundSign => letters[sign] ?? spellings![sign];

/** The letter whose sound a part of a word has. */
export const likeLetter = ({ spellings }: SoundCourse, sign: string): string => spellings?.[sign]?.like ?? sign;

function sameSound(course: SoundCourse, a: string, b: string): boolean {
  return soundSign(course, a).ipa === soundSign(course, b).ipa || !!course.letters[a]?.same?.includes(b);
}

export const inLang = (text: Text, lang: ContentLang): string => text[lang] ?? text.en ?? text.es ?? '';

export type SoundResult = { right: number; mixed: string[] };
type Row = { itemId: string; data: unknown };

/** The last result of each finished lesson, by lesson id. */
export function soundResults(rows: Row[]): Map<string, SoundResult> {
  return new Map(rows.map((r) => [r.itemId, r.data as SoundResult]));
}

export type LetterState = 'known' | 'mixed' | 'new';

export function letterState({ lessons }: SoundCourse, letter: string, results: Map<string, SoundResult>): LetterState {
  if ([...results.values()].some((r) => r.mixed.includes(letter))) return 'mixed';
  return lessons.some((l) => results.has(l.id) && l.letters.includes(letter)) ? 'known' : 'new';
}

export type SoundStep =
  | { kind: 'listen' }
  | { kind: 'pair'; options: string[]; said: string; letters: string[] }
  | { kind: 'blend'; steps: string[] }
  | { kind: 'build'; parts: string[]; tiles: string[] };

const seed = () => Math.floor(Math.random() * 2 ** 32);
const pick = <T>(from: T[], n: number) => shuffleArray(from, seed()).slice(0, n);

/** One round of a lesson: PAIR_QUESTIONS + BUILD_QUESTIONS scored questions, the rest is not scored. */
export function soundRound(course: SoundCourse, lesson: SoundLesson): SoundStep[] {
  return [
    { kind: 'listen' },
    ...pick(lesson.pairs, PAIR_QUESTIONS).map(({ words, letters }): SoundStep => ({ kind: 'pair', options: words, said: pick(words, 1)[0], letters })),
    ...lesson.blend.map((steps): SoundStep => ({ kind: 'blend', steps })),
    ...pick(lesson.build, BUILD_QUESTIONS).map((parts): SoundStep => {
      const used = parts.map(letterOf);
      // the letter a spelling sounds like is the best wrong tile; a letter that sounds the same (j and ly) would be unfair
      const like = used.filter((part) => likeLetter(course, part) !== part).map((part) => likeLetter(course, part));
      const others = lesson.letters.filter((l) => !used.some((part) => sameSound(course, l, part)));
      const extra = [...like, ...pick(others, EXTRA_LETTERS)].slice(0, EXTRA_LETTERS);
      return { kind: 'build', parts, tiles: shuffleArray([...parts, ...extra], seed()) };
    }),
  ];
}
