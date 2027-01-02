import type * as Notifications from 'expo-notifications';
import { useState } from 'react';
import { AppState, Platform } from 'react-native';

import { t } from '@/lib/i18n';
import { clearFlag, isFlagSet, setFlag } from '@/lib/onceFlag';
import { askWebPush, cancelWebPush, planWebPush, webPushAllowed, webPushAvailable } from '@/lib/webPush';

// The learner's own daily reminder (off until asked for): one a day for the next REMIND_DAYS days, planned again each time the app is
// left, so a day with practice gets none, and a week without the app ends them. On Android they are local notifications, no push server,
// no exact alarm; in a browser our server sends them (webPush.ts).
// The native module is required only inside a function: web never loads it.
export const REMINDER_KEY = 'kimacha.dailyReminder';
export const REMIND_DAYS = 7;
const CHANNEL = 'reminder';
const IDS = Array.from({ length: REMIND_DAYS }, (_, i) => `reminder-${i + 1}`);
const EARLIEST_HOUR = 9;
const LATEST_HOUR = 20;

export const phoneReminder = (): boolean => Platform.OS === 'android';
export const reminderAvailable = (): boolean => phoneReminder() || webPushAvailable();

const isOn = (): boolean => (phoneReminder() || webPushAllowed()) && isFlagSet(REMINDER_KEY);

// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only on Android
const api = (): typeof Notifications => require('expo-notifications');

/** The next days at the clock time of `now`, kept between 9:00 and 20:00. */
export function reminderTimes(now: Date): Date[] {
  return IDS.map((_, i) => {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i + 1, now.getHours(), now.getMinutes());
    if (at.getHours() < EARLIEST_HOUR) at.setHours(EARLIEST_HOUR, 0);
    else if (at.getHours() >= LATEST_HOUR) at.setHours(LATEST_HOUR, 0);
    return at;
  });
}

// One native change at a time, so two plans never interleave.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  const next = queue.then(run).catch((e) => {
    console.warn('dailyReminder', e);
    return fallback;
  });
  queue = next;
  return next;
}

async function cancelAll(): Promise<void> {
  for (const id of IDS) await api().cancelScheduledNotificationAsync(id);
}

async function openChannel(): Promise<void> {
  await api().setNotificationChannelAsync(CHANNEL, { name: t().settings.dailyReminder, importance: api().AndroidImportance.DEFAULT, enableVibrate: false, vibrationPattern: null });
}

const planWeb = () => planWebPush(reminderTimes(new Date())[0], t().pcic.remindBody);

async function setWebReminder(on: boolean): Promise<boolean> {
  if (!on) {
    clearFlag(REMINDER_KEY);
    await cancelWebPush();
    return true;
  }
  if (!(await askWebPush())) return false;
  await planWeb();
  setFlag(REMINDER_KEY);
  return true;
}

async function plan(): Promise<void> {
  if (!phoneReminder()) return isOn() ? planWeb() : undefined;
  await cancelAll();
  if (!isOn() || !(await api().getPermissionsAsync()).granted) return;
  await openChannel();
  const type = api().SchedulableTriggerInputTypes.DATE;
  const times = reminderTimes(new Date());
  for (let i = 0; i < times.length; i++) {
    await api().scheduleNotificationAsync({
      identifier: IDS[i],
      content: { title: 'Kimacha', body: t().pcic.remindBody },
      trigger: { type, date: times[i], channelId: CHANNEL },
    });
  }
}

/** Switches the reminder; false when the phone does not allow notifications (it then stays off). */
export function setDailyReminder(on: boolean): Promise<boolean> {
  return inTurn(async () => {
    if (!phoneReminder()) return setWebReminder(on);
    if (!on) {
      clearFlag(REMINDER_KEY);
      await cancelAll();
      return true;
    }
    await openChannel(); // Android shows its permission dialog only when there is a channel
    if (!(await api().requestPermissionsAsync()).granted) return false;
    setFlag(REMINDER_KEY);
    await plan();
    return true;
  }, false);
}

/** Plans the coming days again whenever the app is left. Returns the unsubscribe. */
export function watchDailyReminder(): () => void {
  if (!reminderAvailable()) return () => {};
  if (!phoneReminder() && isOn()) void inTurn(plan, undefined); // a closed tab may not get to it, so the web plans at the start too
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'background' && isOn()) void inTurn(plan, undefined);
  });
  return () => sub.remove();
}

export function useDailyReminder(): { on: boolean; denied: boolean; set: (on: boolean) => Promise<void> } {
  const [on, setOn] = useState(isOn);
  const [denied, setDenied] = useState(false);
  const set = async (wanted: boolean) => {
    const ok = await setDailyReminder(wanted);
    setDenied(wanted && !ok);
    setOn(isOn());
  };
  return { on, denied, set };
}
