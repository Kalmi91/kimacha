// The expo-audio side of the Listening player, required lazily and in its own module like lib/listeningPlayer.ts, so nothing
// touches the native module on import and a jest test stubs this file.
import type { AudioPlayer, AudioSource, AudioStatus } from 'expo-audio';

const lib = () => require('expo-audio') as typeof import('expo-audio');

export type { AudioPlayer, AudioStatus };

export const makePlayer = (source: AudioSource): AudioPlayer => lib().createAudioPlayer(source, { updateInterval: 500 });

/**
 * On: sound goes on with the screen off or another app in front, and other apps' music stops. Off: what the app starts with (nobody
 * else sets a mode), so the read-aloud and the sounds stop in the background as they always did.
 */
export async function setBackgroundAudio(on: boolean): Promise<void> {
  try {
    await lib().setAudioModeAsync(
      on ? { shouldPlayInBackground: true, playsInSilentMode: true, interruptionMode: 'doNotMix' } : { shouldPlayInBackground: false, playsInSilentMode: true },
    );
  } catch (e) {
    console.warn('listening: could not set the audio mode', e);
  }
}
