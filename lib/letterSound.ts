// Plays the bundled sounds of the letter lesson (assets/letter-sounds, made by scripts/letter-sounds.py), on the phone and on
// the web: a speech engine reads a lone letter by its name, not by its sound, and not every device has a voice of the language.
import { freePlayer } from './freePlayer';
import { otherAudioStarts } from './listening/audioInterrupt';
import type { Lang } from './languagePair';
import { makeLetterSoundPlayer } from './letterSoundPlayer';
import { stopSpeaking } from './speech';

// As in scripts/letter-sounds.py: a file name in small letters without accents, so that every system finds it.
const MARKS: Record<string, string> = { '\u0301': '1', '\u0308': '2', '\u030b': '3', '\u0303': '4', ß: '5' };
const slug = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0301\u0308\u030b\u0303ß]/g, (mark) => MARKS[mark]);

export const letterKey = (letter: string) => `l-${slug(letter)}`;
export const wordKey = (word: string) => `w-${slug(word)}`;

let stopCurrent: (() => void) | null = null;

export function stopLetterSound(): void {
  stopCurrent?.();
  stopCurrent = null;
}

/** One sound at a time: a new one stops the one before. */
export function playLetterSound(key: string, lang: Lang): void {
  stopLetterSound();
  stopSpeaking();
  try {
    const player = makeLetterSoundPlayer(key, lang);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      sub.remove();
      freePlayer(player);
    };
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) release();
    });
    stopCurrent = release;
    otherAudioStarts();
    player.play();
  } catch {
    // no sound on this device: the lesson still shows the letters
  }
}
