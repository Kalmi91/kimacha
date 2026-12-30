import type * as Notifications from 'expo-notifications';

import { talkAvailable } from '@/lib/speech/talk/config';

import { sayLines } from './level';
import { AHEAD_DAYS } from './openers';
import type { ChatAhead } from './types';

// One local notification a day. The native module is required only inside a function, behind talkAvailable(): web and the
// Play build never load it. No exact alarm, no push server, no vibration. Fixed identifiers, so planning again replaces.
const CHANNEL = 'maria';
const IDS = Array.from({ length: AHEAD_DAYS }, (_, i) => `maria-${i + 1}`);

// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where the talk exists
const api = (): typeof Notifications => require('expo-notifications');

// one native change at a time, so two plans never interleave
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  const next = queue.then(async () => {
    if (!talkAvailable()) return fallback;
    try {
      return await run();
    } catch (e) {
      console.warn('maria: notifications', e);
      return fallback;
    }
  });
  queue = next;
  return next;
}

const channel = () =>
  api().setNotificationChannelAsync(CHANNEL, { name: 'María', importance: api().AndroidImportance.DEFAULT, enableVibrate: false, vibrationPattern: null });

const cancelAll = async () => {
  for (const id of IDS) await api().cancelScheduledNotificationAsync(id);
};

export const notifyAllowed = (): Promise<boolean> => inTurn(async () => (await api().getPermissionsAsync()).granted, false);

// The channel comes first: Android shows its permission dialog only when there is one.
export const askNotify = (): Promise<boolean> =>
  inTurn(async () => {
    await channel();
    return (await api().requestPermissionsAsync()).granted;
  }, false);

export const cancelMaria = (): Promise<void> => inTurn(cancelAll, undefined);

export const scheduleMaria = (items: ChatAhead[]): Promise<void> =>
  inTurn(async () => {
    await cancelAll();
    if (!(await api().getPermissionsAsync()).granted) return;
    await channel();
    const type = api().SchedulableTriggerInputTypes.DATE;
    for (let i = 0; i < Math.min(items.length, IDS.length); i++) {
      await api().scheduleNotificationAsync({
        identifier: IDS[i],
        content: { title: 'María', body: sayLines(items[i].text).join(' ') },
        trigger: { type, date: items[i].at, channelId: CHANNEL },
      });
    }
  }, undefined);
