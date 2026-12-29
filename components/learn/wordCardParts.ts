// What the three new-word cards (night, line, sweet) share: the two speakers and the word's size on the line and sweet cards.
import { Platform } from 'react-native';

import { speak, speakerGenderFor } from '@/lib/speech';
import { speechLang } from '@/lib/languages';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';

/**
 * A word or an example between or beside other things in a row never gets a box of exactly its own width: on Android the text
 * may then need a pixel or two more than was measured, its last word goes to a line that is not drawn, and "a víz" shows only
 * "a" (4.3.6, Race day and Sweet; which words, depends on the screen). `wide` takes all the free width; `centered` takes
 * a part of it, so that the speaker stays close to a centered text (a browser measures right and needs no more room).
 */
export const rowText = {
  wide: { flex: 1 },
  centered: { flexShrink: 1, flexGrow: Platform.OS === 'web' ? 0 : 0.3 },
};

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
  // several variants ("nem értem / én nem értem"): smaller, or four full-size lines push the translation behind the buttons
  const cap = word.length > 24 || (word.length > 16 && word.includes(' / ')) ? Math.round(base * 0.6) : base;
  if (/\s/.test(word)) {
    const whole = Math.min(cap, Math.floor(room / (word.length * line * fontScale)));
    if (whole >= 0.6 * base) return whole;
  }
  return Math.min(cap, Math.floor(room / (longest * letter * fontScale)));
}
