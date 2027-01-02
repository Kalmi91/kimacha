// A daily reminder on the web. A web page cannot notify once it is closed, but the learner's own calendar can: this makes an event
// that repeats every day, as a Google Calendar link or as an .ics file for Apple Calendar, Outlook and the others. No server.
import { Linking, Platform } from 'react-native';

import { reminderTimes } from '@/lib/dailyReminder';

export const CALENDAR_DAYS = 30;
const SHOWN_AGAIN_KEY = 'kimacha.calendarReminderUntil';
const NEVER = 'never';
const MINUTES = 10;
// The label of the funnel (lib/cloud/funnel.ts): it counts only in a browser that has not been here yet.
const APP_URL = 'https://app.kimacha.com/?src=calendar';
const RULE = `FREQ=DAILY;COUNT=${CALENDAR_DAYS}`;
// A browser inside Facebook, Messenger or Instagram does not download files, so the .ics button would do nothing there.
const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram/;

export type CalendarEvent = { title: string; text: string };

const pad = (n: number) => String(n).padStart(2, '0');
/** Clock time without a zone: the event stays at the same hour where the learner is. */
const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

/** Tomorrow at this clock time, to the quarter hour, between 9:00 and 20:00. */
export function calendarStart(now: Date): Date {
  const at = reminderTimes(now)[0];
  at.setMinutes(Math.floor(at.getMinutes() / 15) * 15, 0, 0);
  return at;
}

const endOf = (start: Date) => new Date(start.getTime() + MINUTES * 60_000);

export function googleCalendarUrl({ title, text }: CalendarEvent, start: Date): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details: `${text}\n${APP_URL}`,
    dates: `${stamp(start)}/${stamp(endOf(start))}`,
    recur: `RRULE:${RULE}`,
  });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (zone) q.set('ctz', zone);
  return `https://calendar.google.com/calendar/render?${q}`;
}

const escapeText = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

// A line of the file holds at most 75 bytes (RFC 5545); the rest goes on after a line break and a space.
function fold(line: string): string {
  const out: string[] = [];
  let part = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encodeURIComponent(ch).replace(/%../g, 'x').length;
    if (bytes + size > 74) {
      out.push(part);
      part = '';
      bytes = 0;
    }
    part += ch;
    bytes += size;
  }
  return [...out, part].join('\r\n ');
}

export function calendarFile({ title, text }: CalendarEvent, start: Date, now: Date): string {
  const utc = now.toISOString().replace(/[-:]|\.\d+/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kimacha//Daily reminder//EN',
    'BEGIN:VEVENT',
    `UID:${now.getTime()}@kimacha.com`,
    `DTSTAMP:${utc}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(endOf(start))}`,
    `RRULE:${RULE}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(`${text}\n${APP_URL}`)}`,
    `URL:${APP_URL}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}

/** On the web, until the learner has made the event; then again when its days are over. After "No thanks" never again. */
export function calendarReminderOffered(now: Date = new Date()): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    const until = localStorage.getItem(SHOWN_AGAIN_KEY);
    return until !== NEVER && now.getTime() >= Number(until ?? 0);
  } catch {
    return true;
  }
}

function store(until: string): void {
  try {
    localStorage.setItem(SHOWN_AGAIN_KEY, until);
  } catch {
    // not stored: the offer stays
  }
}
const remember = (now: Date) => store(String(now.getTime() + CALENDAR_DAYS * 86_400_000));

/** "No thanks": not offered in this browser again. */
export const refuseCalendarReminder = (): void => store(NEVER);

export const calendarFileWorks = (): boolean => typeof navigator !== 'undefined' && !IN_APP_BROWSER.test(navigator.userAgent ?? '');

export function openGoogleCalendar(event: CalendarEvent, now: Date = new Date()): void {
  Linking.openURL(googleCalendarUrl(event, calendarStart(now))).catch(() => {});
  remember(now);
}

export function downloadCalendarFile(event: CalendarEvent, now: Date = new Date()): void {
  const url = URL.createObjectURL(new Blob([calendarFile(event, calendarStart(now), now)], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kimacha.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // Safari reads it only after the learner says yes
  remember(now);
}
