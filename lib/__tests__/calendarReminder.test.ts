import { calendarFile, calendarStart, googleCalendarUrl } from '@/lib/calendarReminder';

const EVENT = { title: 'Kimacha: jöhetnek a szavaid', text: 'Várnak a szavaid, tanulj; egy rövid kör is elég, és holnap megint jön a következő.' };
const NOW = new Date(2027, 0, 31, 18, 40);

it('starts tomorrow at the same time, to the quarter hour, never at night', () => {
  expect(calendarStart(NOW)).toEqual(new Date(2027, 1, 1, 18, 30));
  expect(calendarStart(new Date(2027, 0, 1, 23, 50))).toEqual(new Date(2027, 0, 2, 20, 0));
  expect(calendarStart(new Date(2027, 0, 1, 5, 10))).toEqual(new Date(2027, 0, 2, 9, 0));
});

it('the Google link carries the text, the time, the zone and thirty days', () => {
  const url = new URL(googleCalendarUrl(EVENT, calendarStart(NOW)));
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(url.searchParams.get('text')).toBe(EVENT.title);
  expect(url.searchParams.get('dates')).toBe('20270201T183000/20270201T184000');
  expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY;COUNT=30');
  expect(url.searchParams.get('ctz')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(url.searchParams.get('details')).toContain('https://app.kimacha.com/?src=calendar');
});

it('the file is a valid calendar: escaped text, lines of at most 75 bytes, an alert at the start', () => {
  const file = calendarFile(EVENT, calendarStart(NOW), NOW);
  const lines = file.split('\r\n');
  expect(Math.max(...lines.map((l) => new TextEncoder().encode(l).length))).toBeLessThanOrEqual(75);
  expect(file.replace(/\r\n/g, '')).not.toContain('\n');
  const whole = file.replace(/\r\n /g, '').split('\r\n');
  expect(whole).toContain('DTSTART:20270201T183000');
  expect(whole).toContain('RRULE:FREQ=DAILY;COUNT=30');
  expect(whole).toContain('TRIGGER:PT0M');
  expect(whole).toContain(`DESCRIPTION:Várnak a szavaid\\, tanulj\\; egy rövid kör is elég\\, és holnap megint jön a következő.\\nhttps://app.kimacha.com/?src=calendar`);
});
