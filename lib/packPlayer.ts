// The expo-audio player of one file of the word pack, required lazily and in its own module like lib/chimePlayer.ts: a jest test
// stubs this file, because a stub of expo-audio itself does not always reach a lazy require.
import type { AudioPlayer } from 'expo-audio';

export function makePackPlayer(path: string): AudioPlayer {
  const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
  return createAudioPlayer({ uri: `file://${path}` });
}
