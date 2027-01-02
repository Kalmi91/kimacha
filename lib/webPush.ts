// The daily reminder as a browser notification (the server side is cloud/push.ts, the browser side public/sw.js): the server knows the
// browser's push address and the time of the next reminder, nothing else. An iPhone has it only when the app was opened from the home
// screen; everywhere it is missing the calendar reminder (calendarReminder.ts) stays.
import { Platform } from 'react-native';

const TEXT_STORE = 'kimacha-reminder';

export const webPushAvailable = (): boolean =>
  Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && 'caches' in window;

export const webPushAllowed = (): boolean => webPushAvailable() && Notification.permission === 'granted';

async function api(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(path, { method, ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscription(): Promise<PushSubscription> {
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  if (existing) return existing;
  const { key } = await api('GET', '/api/push/key');
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(String(key)) });
}

/** Asks for the permission when it is not given yet: call it from a tap. False when the learner or the browser says no. */
export async function askWebPush(): Promise<boolean> {
  return (await Notification.requestPermission()) === 'granted';
}

/** Sets the next reminder, or moves it. `text`: what the notification says. */
export async function planWebPush(at: Date, text: string): Promise<void> {
  const sub = await subscription();
  const store = await caches.open(TEXT_STORE);
  await store.put('/reminder-text', new Response(JSON.stringify({ body: text }), { headers: { 'Content-Type': 'application/json' } }));
  await api('POST', '/api/push', { endpoint: sub.endpoint, at: at.getTime() });
}

export async function cancelWebPush(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const sub = await registration?.pushManager.getSubscription();
  if (!sub) return;
  const { endpoint } = sub;
  await sub.unsubscribe(); // first: after this nothing can arrive, also when the server is not reached
  await api('DELETE', '/api/push', { endpoint });
}
