// The expo-audio player of a bundled letter sound, required lazily and in its own module like lib/chimePlayer.ts.
import type { AudioPlayer } from 'expo-audio';

import type { Lang } from './languagePair';
import { LETTER_SOUND_FILES } from './letterSoundFiles';
import { LETTER_SOUND_FILES as DE } from './letterSoundFilesDe';
import { LETTER_SOUND_FILES as EN } from './letterSoundFilesEn';
import { LETTER_SOUND_FILES as ES } from './letterSoundFilesEs';

export const SOUND_FILES: Record<Lang, Record<string, () => number>> = { hu: LETTER_SOUND_FILES, es: ES, de: DE, en: EN };

export function makeLetterSoundPlayer(key: string, lang: Lang): AudioPlayer {
  const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
  return createAudioPlayer(SOUND_FILES[lang][key]());
}
