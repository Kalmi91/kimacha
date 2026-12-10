import { useSyncExternalStore } from 'react';

// Whether a one-time tip of the Words screen (lib/learnTips.ts sets it) covers the card. The card waits for it with
// its keyboard: a focus asked for under the tip's window gets no keyboard, and closing the tip does not bring it (row 408).
let tipOpen = false;
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function setLearnTipOpen(value: boolean): void {
  if (tipOpen === value) return;
  tipOpen = value;
  for (const cb of [...listeners]) cb();
}

export function useLearnTipOpen(): boolean {
  return useSyncExternalStore(subscribe, () => tipOpen, () => false);
}
