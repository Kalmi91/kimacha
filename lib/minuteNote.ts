// The "+1 minute" note. The usage toast (components/UsageToast.tsx, mounted once) says when a minute is full, and the 💬 button
// that every learning screen has shows it in the place of its icon (components/FeedbackModal.tsx): the screen does not move and
// nothing is covered. Kept here, not in the button, so a button that is mounted again with the next card still shows it.
import { useSyncExternalStore } from 'react';

const VISIBLE_MS = 2500;

let on = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const set = (value: boolean) => {
  on = value;
  listeners.forEach((l) => l());
};

export function showMinuteNote(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    set(false);
  }, VISIBLE_MS);
  set(true);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useMinuteNote = (): boolean => useSyncExternalStore(subscribe, () => on, () => false);
