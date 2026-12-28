// The short usage message ("+1 minute", "30 minutes today", the daily goal). The usage toast (components/UsageToast.tsx, mounted
// once) says when there is one, and the screen in front shows it where it moves and covers nothing (Kálmán, 2026-12-28): over
// its progress bar (components/BarNote.tsx), or, only "+1 minute", on the 💬 button of a screen with no such bar
// (components/FeedbackModal.tsx). Kept here, not in those, so a header that is mounted again with the next card still shows it.
import { useEffect, useSyncExternalStore } from 'react';

import { useScreenFocused } from '@/lib/useScreenFocused';

/** `text` is for a bar with room, `short` for a narrow one. */
export type UsageNote = { text: string; short: string; milestone: boolean };

const MINUTE_MS = 2500;
const MILESTONE_MS = 4000;

let note: UsageNote | null = null;
let bars = 0; // the progress bars on the screen in front
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function showUsageNote(next: UsageNote): void {
  if (note?.milestone && !next.milestone) return; // the minute that completes the half hour
  if (timer) clearTimeout(timer);
  timer = setTimeout(
    () => {
      timer = null;
      note = null;
      changed();
    },
    next.milestone ? MILESTONE_MS : MINUTE_MS,
  );
  note = next;
  changed();
}

/** Whether the screen in front has a progress bar that shows the note. */
export const hasNoteBar = (): boolean => bars > 0;

/** The note, for a progress bar: the bar is counted while its screen is in front and it has the `room`. */
export function useBarNote(room: boolean): UsageNote | null {
  const focused = useScreenFocused();
  useEffect(() => {
    if (!focused || !room) return;
    bars += 1;
    changed();
    return () => {
      bars -= 1;
      changed();
    };
  }, [focused, room]);
  return useSyncExternalStore(subscribe, () => (room ? note : null), () => null);
}

/** The "+1 minute" of the 💬 button: null where a progress bar shows it. */
export const useButtonNote = (): UsageNote | null =>
  useSyncExternalStore(subscribe, () => (note && !note.milestone && bars === 0 ? note : null), () => null);
