import { Platform } from 'react-native';

/**
 * The end of a player made with createAudioPlayer. On Android remove() only takes it off expo-audio's list; its sound tracks stay
 * open until release() (or the garbage collector). Without it every recorded card kept 3 of the system's 40 tracks: after about 13
 * cards no recording played, and the phone's own voice spoke 8 s late (emulator, 4.3.6). Nothing may touch the player after this.
 */
export function freePlayer(player: { pause(): void; remove(): void; release?(): void } | null | undefined): void {
  if (!player) return;
  try {
    player.pause();
    player.remove();
  } catch {
    // already removed
  }
  // in a browser remove() does all of it
  if (Platform.OS === 'web') return;
  try {
    player.release?.();
  } catch {
    // already released
  }
}
