import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// Feedback row 768 (web): "haven't figured out yet how i get sound". On the web a card's own read-aloud can be silent
// for three reasons the learner could not see: it waits for the first touch (lib/speech.ts speakAuto), the browser has
// no voice for the language, or the browser has no speechSynthesis at all. lib/speech.ts reports the touch and the
// voice list here; the card shows one short line (components/learn/WebSoundHint.tsx). Android shows nothing.
export type WebSoundHint = { kind: 'tap' } | { kind: 'noVoice'; lang: string } | { kind: 'noEngine' } | null;

let state = { waitingForTouch: false, voiceLangs: null as ReadonlySet<string> | null };
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function setWebSound(patch: Partial<typeof state>): void {
  const next = { ...state, ...patch };
  if (next.waitingForTouch === state.waitingForTouch && next.voiceLangs === state.voiceLangs) return;
  state = next;
  listeners.forEach((listener) => listener());
}

// How many cards on the screen in front say that the sound is missing: the app's red line for the same thing stays away then
// (components/SpeechFeedback.tsx).
let missingShown = 0;

export function noteMissingShown(): () => void {
  const change = (by: number) => {
    missingShown += by;
    listeners.forEach((listener) => listener());
  };
  change(1);
  return () => change(-1);
}

export function useMissingShown(): boolean {
  return useSyncExternalStore(subscribe, () => missingShown > 0, () => false);
}

// The first problem of the card's languages (base codes, 'hu'); a missing voice comes before the touch, a tap would not help.
export function webSoundHint(langs: string[]): WebSoundHint {
  if (Platform.OS !== 'web') return null;
  if (!globalThis.speechSynthesis) return { kind: 'noEngine' };
  const voices = state.voiceLangs; // null = the browser did not list its voices: unknown, no line
  const missing = voices ? langs.find((lang) => !voices.has(lang)) : undefined;
  if (missing) return { kind: 'noVoice', lang: missing };
  return state.waitingForTouch ? { kind: 'tap' } : null;
}

export function useWebSoundHint(langs: string[]): WebSoundHint {
  useSyncExternalStore(subscribe, () => state, () => state);
  return webSoundHint(langs);
}
