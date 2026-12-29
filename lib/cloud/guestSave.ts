// The guest's progress on this browser. The web DB lives in memory, so without an account everything was gone when the tab
// closed. A guest's state (the same payload as the cloud save, lib/cloud/sync.ts) goes into localStorage while the guest phase
// lasts, and the next visit starts from it. An account takes over: signing in clears it. Two tabs of one browser: the last write wins.
import { exportCloudPayload } from './sync';

export const GUEST_SAVE_KEY = 'kimacha.cloud.guestProgress';
export const GUEST_SAVE_INTERVAL_MS = 5000;

export function loadGuestSave(): string | null {
  try {
    return localStorage.getItem(GUEST_SAVE_KEY);
  } catch {
    return null;
  }
}

export function clearGuestSave(): void {
  try {
    localStorage.removeItem(GUEST_SAVE_KEY);
  } catch {
    // nothing stored, nothing to clear
  }
}

// A guest who has not finished the onboarding has nothing worth keeping: the next visit starts clean, as before.
const isOnboarded = (payload: string): boolean => {
  try {
    return !!JSON.parse(JSON.parse(payload).store).onboarding;
  } catch {
    return false;
  }
};

/** Saves the guest's state every GUEST_SAVE_INTERVAL_MS and when the tab is hidden or left, if it changed. Returns the stop. */
export function startGuestSave(): () => void {
  let last = loadGuestSave();
  let stopped = false;
  const save = async () => {
    try {
      const payload = await exportCloudPayload();
      if (stopped || payload === last || !isOnboarded(payload)) return;
      localStorage.setItem(GUEST_SAVE_KEY, payload);
      last = payload;
    } catch {
      // blocked or full storage: the guest goes on as before, the save offer still works
    }
  };
  const onLeave = () => void save();
  const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined' && !!document.addEventListener;
  const timer = setInterval(onLeave, GUEST_SAVE_INTERVAL_MS);
  if (hasDom) {
    document.addEventListener('visibilitychange', onLeave);
    window.addEventListener('pagehide', onLeave);
  }
  return () => {
    stopped = true;
    clearInterval(timer);
    if (hasDom) {
      document.removeEventListener('visibilitychange', onLeave);
      window.removeEventListener('pagehide', onLeave);
    }
  };
}
