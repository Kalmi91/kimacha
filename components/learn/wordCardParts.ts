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

/**
 * `base` for a short text. The whole of it in one line while that keeps at least 0.6 of `base` (the article never stands
 * alone), otherwise as large as its longest word fits `room` px. `letter` = a letter's width in ems; `line` = the same
 * averaged over a phrase, whose space and article are narrow.
 */
export function fitLookWord(word: string, base: number, room: number, letter: number, fontScale: number, line = letter): number {
  const longest = Math.max(...word.split(/\s+/).map((w) => w.length));
  // several long variants ("a / b / c"): smaller, so that the example stays above the buttons
  const cap = word.length > 24 ? Math.round(base * 0.6) : base;
  if (/\s/.test(word)) {
    const whole = Math.min(cap, Math.floor(room / (word.length * line * fontScale)));
    if (whole >= 0.6 * base) return whole;
  }
  return Math.min(cap, Math.floor(room / (longest * letter * fontScale)));
}
