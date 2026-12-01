// One-time popup that explains the "Accents count" switch to Hungarian learners. It opens the first time a typed
// Hungarian answer is accepted only because accents are forgiven. The flag is set at once, so it never shows twice,
// even after a crash.
import { useSyncExternalStore } from 'react';
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export const HU_ACCENT_INTRO_KEY = 'kimacha.huAccentIntroSeen';

let open = false;
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

function emit(): void {
  for (const cb of [...listeners]) cb();
}

/** A Hungarian answer was accepted only because accents are forgiven: open the popup, once per user. */
export function noteHuAccentForgiven(): void {
  if (open || isFlagSet(HU_ACCENT_INTRO_KEY)) return;
  setFlag(HU_ACCENT_INTRO_KEY);
  open = true;
  emit();
}

export function closeHuAccentIntro(): void {
  if (!open) return;
  open = false;
  emit();
}

export function useHuAccentIntroOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false);
}

/** Non-hook read of the popup state, for code that must not open another popup at the same time. */
export function isHuAccentIntroOpen(): boolean {
  return open;
}

/** Test helper: close the popup without touching the stored flag. */
export function resetHuAccentIntroForTests(): void {
  open = false;
  listeners.clear();
}
