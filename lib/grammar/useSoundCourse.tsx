import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { soundCourse, type SoundCourse } from '@/lib/grammar/sounds';
import type { Lang } from '@/lib/languagePair';
import { letterKey, playLetterSound, wordKey } from '@/lib/letterSound';

type Value = { lang: Lang; course: SoundCourse; playLetter: (letter: string) => void; playWord: (word: string) => void };

const Context = createContext<Value | null>(null);

/** The language whose letters are taught, for every part of the board and its lessons. */
export function SoundCourseProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const value = useMemo((): Value => {
    const course = soundCourse(lang);
    const playWord = (word: string) => playLetterSound(wordKey(word), lang);
    const playLetter = (letter: string) => {
      const say = course.letters[letter.toLowerCase()]?.say;
      if (say) playWord(say);
      else playLetterSound(letterKey(letter), lang);
    };
    return { lang, course, playLetter, playWord };
  }, [lang]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSoundCourse(): Value {
  const value = useContext(Context);
  if (!value) throw new Error('useSoundCourse needs a SoundCourseProvider');
  return value;
}
