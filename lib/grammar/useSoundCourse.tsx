import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { letterOf, likeLetter, soundCourse, type SoundCourse } from '@/lib/grammar/sounds';
import type { Lang } from '@/lib/languagePair';
import { letterKey, playLetterSound, wordKey } from '@/lib/letterSound';

type Value = {
  lang: Lang;
  course: SoundCourse;
  /** What a letter or spelling plays when it is taught: a letter its sound, a spelling a word with it. */
  playLetter: (sign: string) => void;
  /** What it plays inside a word that is being built. */
  playPart: (sign: string) => void;
  playWord: (word: string) => void;
};

const Context = createContext<Value | null>(null);

/** The language whose letters are taught, for every part of the board and its lessons. */
export function SoundCourseProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const value = useMemo((): Value => {
    const course = soundCourse(lang);
    const playWord = (word: string) => playLetterSound(wordKey(word), lang);
    const playPart = (sign: string) => {
      const letter = likeLetter(course, letterOf(sign));
      const say = course.letters[letter].say;
      if (say) playWord(say);
      else playLetterSound(letterKey(letter), lang);
    };
    const playLetter = (sign: string) => {
      const spelling = course.spellings?.[sign];
      if (spelling) playWord(spelling.words[0]);
      else playPart(sign);
    };
    return { lang, course, playLetter, playPart, playWord };
  }, [lang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSoundCourse(): Value {
  const value = useContext(Context);
  if (!value) throw new Error('useSoundCourse needs a SoundCourseProvider');
  return value;
}
