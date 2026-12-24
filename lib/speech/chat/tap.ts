import type * as Notifications from 'expo-notifications';

import type { DB } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';

// A tap on María's notification: it opens her chat once. Kept apart and small, the root layout loads it at startup
// (only where the talk exists); it loads no other chat code.
const KEY_TAP = 'speech-maria-tap';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where the talk exists
const api = (): typeof Notifications => require('expo-notifications');

let wanted = false;
const listeners = new Set<() => void>();
const claimed = new Set<string>();
let launch: Promise<boolean> | null = null;
let launchOpened = false;

export function wantMaria(): void {
  wanted = true;
  listeners.forEach((l) => l());
}

/** True once after wantMaria(): the Speak tab then opens the chat. */
export function takeWanted(): boolean {
  const was = wanted;
  wanted = false;
  return was;
}

export function subscribeWanted(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// The identifiers repeat after each planning, so the delivery time is part of what was handled.
async function claim(db: DB, response: Notifications.NotificationResponse | null): Promise<boolean> {
  const id = response?.notification.request.identifier;
  if (!response || !id?.startsWith('maria-')) return false;
  const key = `${id}@${response.notification.date}`;
  if (claimed.has(key)) return false;
  claimed.add(key);
  if ((await loadResumeValue(db, KEY_TAP)) === key) return false;
  await saveResumeValue(db, KEY_TAP, key);
  return true;
}

/** Was the app started by a tap that was not handled yet? Read once per start. */
export function launchedByTap(db: DB): Promise<boolean> {
  launch ??= Promise.resolve()
    .then(() => claim(db, api().getLastNotificationResponse()))
    .catch(() => false);
  return launch;
}

/** Calls `open` for a tap on a cold start and while the app runs, once per notification. */
export function watchMariaTaps(db: DB, open: () => void): () => void {
  void launchedByTap(db).then((hit) => {
    if (hit && !launchOpened) open();
    launchOpened = true;
  });
  const sub = api().addNotificationResponseReceivedListener((r) => {
    void claim(db, r).then((hit) => hit && open());
  });
  return () => sub.remove();
}

export function resetTapsForTest(): void {
  wanted = false;
  launch = null;
  launchOpened = false;
  claimed.clear();
  listeners.clear();
}
