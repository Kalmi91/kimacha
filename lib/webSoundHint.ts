import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { hasWebClip } from './webVoices';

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

/** The text a card reads aloud in each of its languages (base codes, 'hu'). */
export type CardTexts = Partial<Record<string, string>>;

// Whether the site has its own recording of a text, by language and text. A recording needs no browser voice.
const recorded = new Map<string, boolean>();
const keyOf = (lang: string, text: string) => `${lang}|${text}`;

function noteRecorded(lang: string, text: string): void {
  void hasWebClip(lang, text).then((has) => {
    if (recorded.get(keyOf(lang, text)) === has) return;
    recorded.set(keyOf(lang, text), has);
    state = { ...state };
    listeners.forEach((listener) => listener());
  });
}

// The first problem of the card's texts; a missing voice comes before the touch, a tap would not help.
function webSoundHint(texts: CardTexts): WebSoundHint {
  if (Platform.OS !== 'web') return null;
  // not known yet = no line, so that a line does not flash up and go
  const silent = Object.keys(texts).filter((lang) => recorded.get(keyOf(lang, texts[lang] ?? '')) === false);
  if (!globalThis.speechSynthesis && silent.length > 0) return { kind: 'noEngine' };
  const voices = state.voiceLangs; // null = the browser did not list its voices: unknown, no line
  const missing = voices ? silent.find((lang) => !voices.has(lang)) : undefined;
  if (missing) return { kind: 'noVoice', lang: missing };
  return state.waitingForTouch ? { kind: 'tap' } : null;
}

export function useWebSoundHint(texts: CardTexts): WebSoundHint {
  useSyncExternalStore(subscribe, () => state, () => state);
  const asked = JSON.stringify(texts);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    for (const [lang, text] of Object.entries(JSON.parse(asked) as CardTexts)) noteRecorded(lang, text ?? '');
  }, [asked]);
  return webSoundHint(texts);
}
