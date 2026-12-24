// The Listening player keeps playing on every screen, so whatever else of the app makes a sound or opens the microphone says so
// here first, and the player pauses. No imports on purpose: the speech and sound modules must not load the player.

let onStart: (() => void) | null = null;

/** Called right before another sound of the app, or the microphone, starts. */
export function otherAudioStarts(): void {
  onStart?.();
}

/** The Listening player's reaction (there is one player). */
export function onOtherAudio(fn: () => void): void {
  onStart = fn;
}
