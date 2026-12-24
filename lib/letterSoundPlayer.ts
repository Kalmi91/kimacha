// The expo-audio player of a bundled letter sound, required lazily and in its own module like lib/chimePlayer.ts.
import type { AudioPlayer } from 'expo-audio';

import { LETTER_SOUND_FILES } from './letterSoundFiles';

export function makeLetterSoundPlayer(key: string): AudioPlayer {
  const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
  return createAudioPlayer(LETTER_SOUND_FILES[key]());
}
