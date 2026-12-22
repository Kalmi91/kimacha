// What the three new-word cards (night, line, sweet) share: the two speakers and the word's size on the line and sweet cards.
import { speak, speakerGenderFor } from '@/lib/speech';
import { speechLang } from '@/lib/languages';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';

export function wordSpeakers(sides: IntroSides, target: Lang) {
  const locale = speechLang(target);
  return {
    word: () => speak(sides.word, locale),
    example: () => sides.example && speak(sides.example.text, locale, { gender: speakerGenderFor(sides.word, locale) }),
  };
}

/** `base` for a short word, smaller so that the longest word of it fits `room` px; `letter` = a letter's width in ems. */
export function fitLookWord(word: string, base: number, room: number, letter: number, fontScale: number): number {
  const longest = Math.max(...word.split(/\s+/).map((w) => w.length));
  // several long variants ("a / b / c"): smaller, so that the example stays above the buttons
  const cap = word.length > 24 ? Math.round(base * 0.6) : base;
  return Math.min(cap, Math.floor(room / (longest * letter * fontScale)));
}
