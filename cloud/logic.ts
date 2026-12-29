// The decisions of the web cloud API that need no Workers runtime: input parsing, the lock rule, the token header.
// worker.ts calls these; lib/cloud/__tests__/workerLogic.test.ts tests them under jest. Keep this file free of Workers
// globals and types, because the root typecheck pulls it in through that test.
import { isValidName, isValidNewPin, isValidPin } from '../lib/cloud/validate';
import { USAGE_SECTIONS, type SectionDay, type SectionMinutes } from '../lib/usageSections';

// Wrong PINs from one address, over all names, before its first ban of BAN_FIRST_SEC. Every further wrong PIN doubles the ban, up to
// BAN_MAX_SEC. The count is forgotten after FORGET_SEC without a wrong PIN, not by a good login: a guesser has an account too.
export const MAX_FAILS = 10;
export const BAN_FIRST_SEC = 3 * 60;
export const BAN_MAX_SEC = 24 * 60 * 60;
export const FORGET_SEC = 24 * 60 * 60;
export const LOCK_SEC = 15 * 60;
// Wrong PINs for one name from all addresses together, inside one window of LOCK_SEC, before the whole name is locked.
// A stranger who knows only the name gets his own address banned (MAX_FAILS) long before that.
export const MAX_NAME_FAILS = 50;
export const MAX_PAYLOAD_CHARS = 1_000_000;
// The largest request bodies that are read at all. Progress is JSON inside JSON, so its quotes take more bytes than characters.
export const SMALL_BODY_MAX_BYTES = 64 * 1024;
export const PROGRESS_BODY_MAX_BYTES = 4 * MAX_PAYLOAD_CHARS;
export const NEW_ACCOUNTS_PER_DAY = 20; // accounts made from one address per UTC day (a school class behind one address still fits)

function asRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

/** The POST /api/login body, or null when it breaks the name / PIN rule (-> 400 bad_input). */
export function parseLogin(body: unknown): { name: string; pin: string } | null {
  const rec = asRecord(body);
  if (!rec || typeof rec.name !== 'string' || typeof rec.pin !== 'string') return null;
  if (!isValidName(rec.name) || !isValidPin(rec.pin)) return null;
  return { name: rec.name, pin: rec.pin };
}

/** The POST /api/pin body: the current PIN and the new one, or null (-> 400 bad_input). */
export function parsePinChange(body: unknown): { pin: string; newPin: string } | null {
  const rec = asRecord(body);
  if (!rec || typeof rec.pin !== 'string' || typeof rec.newPin !== 'string') return null;
  if (!isValidPin(rec.pin) || !isValidNewPin(rec.newPin)) return null;
  return { pin: rec.pin, newPin: rec.newPin };
}

export type PayloadResult = { ok: true; payload: string } | { ok: false; status: 400 | 413; error: 'bad_input' | 'too_large' };

/** The PUT /api/progress body: a string payload of at most MAX_PAYLOAD_CHARS characters. */
export function parsePayload(body: unknown): PayloadResult {
  const rec = asRecord(body);
  if (!rec || typeof rec.payload !== 'string') return { ok: false, status: 400, error: 'bad_input' };
  if (rec.payload.length > MAX_PAYLOAD_CHARS) return { ok: false, status: 413, error: 'too_large' };
  return { ok: true, payload: rec.payload };
}

/**
 * The server revision a PUT /api/progress body says its payload is based on: `rev` null when the body has none (an old client:
 * the write is unconditional, as before), not ok when `rev` is there but is not a non-negative integer (-> 400 bad_input).
 */
export function parseBaseRev(body: unknown): { ok: true; rev: number | null } | { ok: false } {
  const rev = asRecord(body)?.rev;
  if (rev === undefined) return { ok: true, rev: null };
  return typeof rev === 'number' && Number.isSafeInteger(rev) && rev >= 0 ? { ok: true, rev } : { ok: false };
}

/** The address of the request as Cloudflare names it, '' when the header is missing (all such requests share one address). */
export function clientIp(header: string | null): string {
  return (header ?? '').trim().slice(0, 64);
}

/** The name as typed, for display: NFC, trimmed, inner whitespace collapsed (the case is kept, unlike nameKey). */
export function displayName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Whole seconds left of a lock, 0 when there is none (or it has run out). `lockedUntil` and `now` are epoch ms. */
export function lockRemainingSec(lockedUntil: number | null, now: number): number {
  if (lockedUntil === null || lockedUntil <= now) return 0;
  return Math.ceil((lockedUntil - now) / 1000);
}

/** The counter state after one more wrong PIN: the `maxFails`-th in a row locks for LOCK_SEC and restarts the count. */
export function afterBadPin(failCount: number, now: number, maxFails: number): { failCount: number; lockedUntil: number | null } {
  const next = failCount + 1;
  if (next >= maxFails) return { failCount: 0, lockedUntil: now + LOCK_SEC * 1000 };
  return { failCount: next, lockedUntil: null };
}

/** How long `count` wrong PINs ban an address, counted from the last of them: 0 below MAX_FAILS, then 3 minutes, 6, 12, ... */
export function banSec(count: number): number {
  return count < MAX_FAILS ? 0 : Math.min(BAN_FIRST_SEC * 2 ** (count - MAX_FAILS), BAN_MAX_SEC);
}

/**
 * The name-wide counter after one more wrong PIN at `now`. The count lives inside one window of LOCK_SEC that starts with its
 * first wrong PIN (`failSince`, epoch ms); a window that is that old (or none) is dropped and this PIN starts a new one. So
 * only MAX_NAME_FAILS wrong PINs inside one window lock the name, however many windows a slow guesser spreads them over.
 */
export function afterBadPinForName(failCount: number, failSince: number | null, now: number): { failCount: number; lockedUntil: number | null; failSince: number } {
  const stale = failSince === null || now - failSince >= LOCK_SEC * 1000; // the same edge as lockRemainingSec: at the end of a window it is over
  return { ...afterBadPin(stale ? 0 : failCount, now, MAX_NAME_FAILS), failSince: stale ? now : failSince };
}

/** The token out of an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer (\S+)$/.exec(header ?? '');
  return m ? m[1] : null;
}

/** String compare whose running time does not depend on where the first difference is (for the PIN hash). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whether the request may read /api/admin/stats: the bearer token equals ADMIN_KEY. A missing or short (< 32 chars) key opens nothing. */
export function adminAuthorized(authHeader: string | null, adminKey: string | undefined): boolean {
  if (adminKey === undefined || adminKey.length < 32) return false;
  const token = bearerToken(authHeader);
  return token !== null && safeEqual(token, adminKey);
}

/** What the saved progress says about the use of the app; null / 0 where the payload has nothing (or nothing readable). */
export type UsageSummary = {
  pair: string | null;
  level: string | null;
  minutesTotal: number;
  minutes7d: number;
  activeDays: number;
  lastActiveDay: string | null;
  xpTotal: number;
  streak: number;
  longestStreak: number;
  done: DoneSummary;
};

/** What the account has done so far, per part of the app, over all its language pairs. */
export type DoneSummary = {
  words: number; // cards answered at least once
  grammar: number; // lessons done
  sentences: number; // sentences that passed at least one rung of the ladder
  speaking: number; // stories and listenings done
  exams: number; // level exams and practice exams with a result
};

/** `day` (YYYY-MM-DD) moved by `delta` days, in UTC; '' when `day` is not a date. */
function shiftDay(day: string, delta: number): string {
  const ms = Date.parse(day + 'T00:00:00Z') + delta * 86_400_000;
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10);
}

/** A JSON string as an object, or null (not JSON, or not an object). Never throws. */
function parseObject(text: unknown): Record<string, unknown> | null {
  if (typeof text !== 'string') return null;
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return null;
  }
}

/** A serialized Map (`[key, value][]`) as entries with a string key; anything else in it is skipped. */
function mapEntries(value: unknown): [string, unknown][] {
  if (!Array.isArray(value)) return [];
  const out: [string, unknown][] = [];
  for (const e of value) if (Array.isArray(e) && typeof e[0] === 'string') out.push([e[0], e[1]]);
  return out;
}

/** The (date, number) entries of a serialized Map<string, number> (usageMinutes, dailyXp). */
function numberEntries(value: unknown): [string, number][] {
  return mapEntries(value).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]));
}

const noneDone = (): DoneSummary => ({ words: 0, grammar: 0, sentences: 0, speaking: 0, exams: 0 });

// game_progress key (lib: GRAMMAR_PROGRESS_KEY, LADDER_KEY, SPEECH_PROGRESS_KEY, LISTENING_PROGRESS_KEY, EXAM_PROGRESS_KEY,
// MOCK_EXAM_PROGRESS_KEY) -> what a row counts as, and the row states that count. The strings are copied: those modules pull in the app.
const DONE_GAMES = new Map<string, [keyof DoneSummary, readonly string[]]>([
  ['grammar-course', ['grammar', ['done']]],
  ['sentence-ladder', ['sentences', ['rung2', 'rung3', 'learned']]],
  ['speech-stories', ['speaking', ['done']]],
  ['speech-listening', ['speaking', ['done']]],
  ['level-exam', ['exams', ['passed', 'failed']]],
  ['mock-exam', ['exams', ['passed', 'failed']]],
]);

function doneSummary(state: Record<string, unknown>): DoneSummary {
  const done = noneDone();
  for (const [, card] of mapEntries(state.pcicCards)) if (typeof asRecord(card)?.lastReview === 'string') done.words += 1;
  for (const [key, rows] of mapEntries(state.gameProgress)) {
    const game = DONE_GAMES.get(key.slice(key.lastIndexOf(':') + 1)); // the key is `${pair}:${gameId}`
    if (!game) continue;
    for (const [, row] of mapEntries(rows)) {
      const rowState = asRecord(row)?.state;
      if (typeof rowState === 'string' && game[1].includes(rowState)) done[game[0]] += 1;
    }
  }
  return done;
}

/**
 * The usage figures out of a stored progress payload (`{ v, store, resume }`, lib/cloud/sync.ts; `store` is
 * MemoryStore.serializeState). `today` is YYYY-MM-DD (UTC). Never throws: whatever cannot be read stays null / 0.
 */
export function usageSummary(payload: string | null, today: string): UsageSummary {
  const sum: UsageSummary = { pair: null, level: null, minutesTotal: 0, minutes7d: 0, activeDays: 0, lastActiveDay: null, xpTotal: 0, streak: 0, longestStreak: 0, done: noneDone() };
  const state = parseObject(parseObject(payload)?.store);
  if (!state) return sum;

  sum.done = doneSummary(state);

  const ob = asRecord(state.onboarding);
  const levels = mapEntries(state.userLevels);
  if (ob && typeof ob.source === 'string' && typeof ob.target === 'string') {
    sum.pair = ob.source + '→' + ob.target;
    const own = (entries: [string, unknown][]) => asRecord(entries.find(([pair]) => pair === ob.source + '-' + ob.target)?.[1]);
    const lv = own(mapEntries(state.settings))?.pcic_level ?? own(levels)?.level; // userLevels is where older builds kept it
    if (typeof lv === 'string') sum.level = lv;
  }
  if (sum.level === null && levels.length > 0) {
    const lv = asRecord(levels[0][1])?.level;
    if (typeof lv === 'string') sum.level = lv;
  }

  const from = shiftDay(today, -6);
  for (const [date, minutes] of numberEntries(state.usageMinutes)) {
    sum.minutesTotal += minutes;
    if (date >= from) sum.minutes7d += minutes; // no upper bound: a learner east of UTC can already be on tomorrow
    if (minutes > 0) {
      sum.activeDays += 1;
      if (sum.lastActiveDay === null || date > sum.lastActiveDay) sum.lastActiveDay = date;
    }
  }
  sum.xpTotal = Math.round(numberEntries(state.dailyXp).reduce((acc, [, tenths]) => acc + tenths, 0) / 10);

  const streak = asRecord(state.streak);
  if (streak) {
    const current = typeof streak.current_count === 'number' && Number.isFinite(streak.current_count) ? streak.current_count : 0;
    const broken = typeof streak.last_date === 'string' && streak.last_date < shiftDay(today, -1);
    sum.streak = broken ? 0 : current;
    if (typeof streak.longest_count === 'number' && Number.isFinite(streak.longest_count)) sum.longestStreak = streak.longest_count;
  }
  // A sum of finite values can still overflow to Infinity: cap it, so the admin JSON never holds a non-finite number.
  for (const k of ['minutesTotal', 'minutes7d', 'xpTotal'] as const) if (!Number.isFinite(sum[k])) sum[k] = Number.MAX_SAFE_INTEGER;
  return sum;
}

/** One row of the admin SQL; `first_login` / `last_login` are epoch ms (tokens.created_at). */
export type AdminUserRow = {
  display_name: string;
  updated_at: string | null;
  payload: string | null;
  payload_chars: number | null;
  logins: number;
  first_login: number | null;
  last_login: number | null;
};

/** One account as the admin page gets it: no PIN hash, no salt, no payload, only counts, ISO dates and the usage figures. */
export type AdminUserStat = UsageSummary & {
  name: string;
  logins: number;
  firstLogin: string | null;
  lastLogin: string | null;
  lastSave: string | null;
  progressKb: number;
};

/** The admin rows as stats, the most recent activity (last login or save) first, accounts with no activity last. */
export function toAdminStats(rows: AdminUserRow[], today: string): AdminUserStat[] {
  const activity = (r: AdminUserRow): number => {
    const save = r.updated_at === null ? NaN : Date.parse(r.updated_at);
    return Math.max(r.last_login ?? -Infinity, Number.isNaN(save) ? -Infinity : save);
  };
  const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
  return rows
    .map((r) => {
      const chars = r.payload_chars ?? 0;
      const stat: AdminUserStat = {
        name: r.display_name,
        logins: r.logins,
        firstLogin: iso(r.first_login),
        lastLogin: iso(r.last_login),
        lastSave: r.updated_at,
        progressKb: chars > 0 ? Math.max(1, Math.round(chars / 1024)) : 0,
        ...usageSummary(r.payload, today),
      };
      return { stat, at: activity(r) };
    })
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .map((x) => x.stat);
}

// The weekly XP leaderboard (PLAN-rangsor.md, "API-szerződés"): the table `board` holds one row per player, `daily_xp` is a JSON
// array of [date, tenths] pairs (tenths of XP, the unit of dailyXp in the app's MemoryStore).
export const BOARD_MAX_TENTHS = 20_000; // one pushed day is clamped to this (2000 XP)
export const BOARD_WINDOW_DAYS = 14; // pushed days reach back this many days from today (today included), and one day ahead
export const BOARD_MAX_DAYS = 20; // entries of a PUT /api/board/xp body that are read, the rest is ignored
export const BOARD_MAX_ROWS = 50; // rows of the GET /api/board list
export const BOARD_MAX_MINUTES = 1440; // one pushed day of learning minutes is clamped to this (24 h)
export const BOARD_JOINS_PER_DAY = 10; // POST /api/board/join per address and UTC day
export const BOARD_RETENTION_DAYS = 28; // a board row nobody pushed to for this long is deleted (orphan devices, squatted names)

/** Whether `s` is a real calendar date written YYYY-MM-DD (2026-02-30 is not). */
function isIsoDay(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const ms = Date.parse(s + 'T00:00:00Z');
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === s;
}

/** The POST /api/board/join body's name, or null when it breaks the login name rule (-> 400 bad_input). */
export function parseBoardName(body: unknown): string | null {
  const name = asRecord(body)?.name;
  return typeof name === 'string' && isValidName(name) ? name : null;
}

/**
 * The PUT /api/board/xp body as the days to store: `days` is a list of [date, tenths]; an entry whose date is not YYYY-MM-DD,
 * is outside [utcToday - (BOARD_WINDOW_DAYS - 1), utcToday + 1] or whose tenths is not an integer is dropped, tenths is clamped
 * to 0..BOARD_MAX_TENTHS, of a repeated date the last one counts, only the first BOARD_MAX_DAYS entries are read. Sorted by date.
 * Null when `days` is not an array (-> 400 bad_input). Never throws.
 */
export function parseBoardDays(body: unknown, utcToday: string): [string, number][] | null {
  const days = asRecord(body)?.days;
  if (!Array.isArray(days)) return null;
  const from = shiftDay(utcToday, 1 - BOARD_WINDOW_DAYS);
  const to = shiftDay(utcToday, 1);
  const byDay = new Map<string, number>();
  for (const e of days.slice(0, BOARD_MAX_DAYS)) {
    if (!Array.isArray(e) || !isIsoDay(e[0]) || e[0] < from || e[0] > to || !Number.isInteger(e[1])) continue;
    byDay.set(e[0], Math.min(Math.max(e[1], 0), BOARD_MAX_TENTHS));
  }
  return [...byDay].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The PUT /api/board/xp body's learning minutes as the days to store: `minutes` is a list of [date, whole minutes], filtered, clamped
 * to 0..BOARD_MAX_MINUTES and sorted exactly like parseBoardDays. Null when `minutes` is missing or not an array: an old client sends
 * none, and the stored minutes then stay as they are (no error). Never throws.
 */
export function parseBoardMinutes(body: unknown, utcToday: string): [string, number][] | null {
  const minutes = asRecord(body)?.minutes;
  if (!Array.isArray(minutes)) return null;
  const from = shiftDay(utcToday, 1 - BOARD_WINDOW_DAYS);
  const to = shiftDay(utcToday, 1);
  const byDay = new Map<string, number>();
  for (const e of minutes.slice(0, BOARD_MAX_DAYS)) {
    if (!Array.isArray(e) || !isIsoDay(e[0]) || e[0] < from || e[0] > to || !Number.isInteger(e[1])) continue;
    byDay.set(e[0], Math.min(Math.max(e[1], 0), BOARD_MAX_MINUTES));
  }
  return [...byDay].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The stored learning minutes with a push merged in: per day the larger of the stored and the pushed figure, so minutes never go
 * down (a fresh install or a second device that has counted less cannot lower the week). Days older than the push window are dropped.
 * `stored` is the `daily_minutes` JSON text; whatever cannot be read counts as nothing. Sorted by date. Never throws.
 */
export function mergeBoardMinutes(stored: string, pushed: [string, number][], utcToday: string): [string, number][] {
  const from = shiftDay(utcToday, 1 - BOARD_WINDOW_DAYS);
  const byDay = new Map<string, number>();
  let old: unknown;
  try {
    old = JSON.parse(stored);
  } catch {
    old = [];
  }
  const add = (date: string, minutes: number) => {
    if (date >= from) byDay.set(date, Math.max(byDay.get(date) ?? 0, minutes));
  };
  if (Array.isArray(old)) for (const e of old) if (Array.isArray(e) && isIsoDay(e[0]) && Number.isInteger(e[1])) add(e[0], Math.min(Math.max(e[1], 0), BOARD_MAX_MINUTES));
  for (const [date, minutes] of pushed) add(date, minutes);
  return [...byDay].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
}

function sectionMinutes(value: unknown): SectionMinutes {
  const record = asRecord(value);
  const out: SectionMinutes = {};
  for (const section of USAGE_SECTIONS) {
    const minutes = record?.[section];
    if (typeof minutes === 'number' && Number.isInteger(minutes) && minutes > 0) out[section] = Math.min(minutes, BOARD_MAX_MINUTES);
  }
  return out;
}

/**
 * The PUT /api/board/xp body's learning minutes per part of the app: `sections` is a list of [date, { section: whole minutes }], its
 * days filtered like parseBoardDays, unknown sections dropped. Null when it is missing or not an array (an old client). Never throws.
 */
export function parseBoardSections(body: unknown, utcToday: string): SectionDay[] | null {
  const sections = asRecord(body)?.sections;
  if (!Array.isArray(sections)) return null;
  const from = shiftDay(utcToday, 1 - BOARD_WINDOW_DAYS);
  const to = shiftDay(utcToday, 1);
  return sections
    .slice(0, BOARD_MAX_DAYS)
    .filter((e): e is [string, unknown] => Array.isArray(e) && isIsoDay(e[0]) && e[0] >= from && e[0] <= to)
    .map(([date, minutes]): SectionDay => [date, sectionMinutes(minutes)]);
}

/** The stored [date, { section: minutes }] JSON text as days; whatever cannot be read counts as nothing. Never throws. */
function storedSections(stored: string): SectionDay[] {
  try {
    const days: unknown = JSON.parse(stored);
    return Array.isArray(days) ? days.filter((e) => Array.isArray(e) && isIsoDay(e[0])).map((e): SectionDay => [e[0], sectionMinutes(e[1])]) : [];
  } catch {
    return [];
  }
}

/** The stored section minutes with a push merged in, by the rule of mergeBoardMinutes: per day and section the larger figure. */
export function mergeBoardSections(stored: string, pushed: SectionDay[], utcToday: string): SectionDay[] {
  const from = shiftDay(utcToday, 1 - BOARD_WINDOW_DAYS);
  const byDay = new Map<string, SectionMinutes>();
  for (const [date, minutes] of [...storedSections(stored), ...pushed]) {
    if (date < from) continue;
    const day = byDay.get(date) ?? {};
    for (const section of USAGE_SECTIONS) {
      const larger = Math.max(day[section] ?? 0, minutes[section] ?? 0);
      if (larger > 0) day[section] = larger;
    }
    byDay.set(date, day);
  }
  return [...byDay].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** One row of the admin SQL over `board`; `kind` is the first letter of the owner: 'u' a web account, 'd' a device of the app. */
export type AdminPlayerRow = { display_name: string; kind: string; daily_xp: string; daily_minutes: string; daily_sections: string; updated_at: string };

/** One player of the leaderboard as the admin page gets it, summed over the stored days (the last BOARD_WINDOW_DAYS before the last push). */
export type AdminPlayer = { name: string; web: boolean; xp: number; minutes: number; sections: SectionMinutes; lastPush: string };

/** The board rows for the admin page, the latest push first. Never throws. */
export function toAdminPlayers(rows: AdminPlayerRow[]): AdminPlayer[] {
  const total = (stored: string): number => {
    try {
      return numberEntries(JSON.parse(stored)).reduce((sum, [, n]) => sum + n, 0);
    } catch {
      return 0;
    }
  };
  return rows
    .map((r) => {
      const sections: SectionMinutes = {};
      for (const [, day] of storedSections(r.daily_sections)) for (const s of USAGE_SECTIONS) if (day[s]) sections[s] = (sections[s] ?? 0) + day[s];
      return { name: r.display_name, web: r.kind === 'u', xp: Math.round(total(r.daily_xp) / 10), minutes: total(r.daily_minutes), sections, lastPush: r.updated_at };
    })
    .sort((a, b) => (a.lastPush < b.lastPush ? 1 : a.lastPush > b.lastPush ? -1 : 0));
}

export type BoardMetric = 'xp' | 'time';

/** The GET /api/board `?metric=`: 'time' ranks by learning minutes, anything else (or nothing: an old client) by XP. */
export function parseBoardMetric(param: string | null): BoardMetric {
  return param === 'time' ? 'time' : 'xp';
}

/** The day a GET /api/board counts as today: the client's `?today=` when it is a real date at most 1 day from `utcToday` (its time zone), else `utcToday`. */
export function boardToday(param: string | null, utcToday: string): string {
  return isIsoDay(param) && param >= shiftDay(utcToday, -1) && param <= shiftDay(utcToday, 1) ? param : utcToday;
}

/** The Monday (YYYY-MM-DD) of the week `today` is in; weeks run Monday to Sunday. '' when `today` is not a date. */
export function weekStartOf(today: string): string {
  if (!isIsoDay(today)) return '';
  const sinceMonday = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return shiftDay(today, -sinceMonday);
}

/** Whole seconds from `now` (epoch ms) to the next 00:00 UTC, 1..86400 (the end of the join limit's day). */
export function secondsToNextUtcDay(now: number): number {
  return Math.ceil((86_400_000 - (now % 86_400_000)) / 1000);
}

/** One player as the board table has it; `dailyXp` / `dailyMinutes` are the stored JSON texts (`dailyMinutes` missing = no minutes). */
export type BoardEntry = { owner: string; name: string; dailyXp: string; dailyMinutes?: string };
export type BoardRow = { rank: number; name: string; xp: number; minutes: number; me: boolean };
export type BoardRanking = { rows: BoardRow[]; me: { rank: number; xp: number; minutes: number; name: string } | null };

/** The sum of the numbers a stored `[date, number][]` text holds inside the week that starts on `weekStart`. 0 for whatever cannot be read. */
function weekTotal(text: string, weekStart: string): number {
  const end = shiftDay(weekStart, 6);
  let days: unknown;
  try {
    days = JSON.parse(text);
  } catch {
    return 0;
  }
  if (!Array.isArray(days)) return 0;
  let total = 0;
  for (const e of days) if (Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'number' && Number.isFinite(e[1]) && e[0] >= weekStart && e[0] <= end) total += e[1];
  return total;
}

/** The XP of a stored `daily_xp` text inside the week that starts on `weekStart`: the tenths of its 7 days summed, / 10, rounded. 0 for whatever cannot be read. */
function weekXp(dailyXp: string, weekStart: string): number {
  return Math.round(weekTotal(dailyXp, weekStart) / 10);
}

/** The learning minutes of a stored `daily_minutes` text inside the week that starts on `weekStart`, rounded. 0 for whatever cannot be read. */
function weekMinutes(dailyMinutes: string | undefined, weekStart: string): number {
  return dailyMinutes === undefined ? 0 : Math.round(weekTotal(dailyMinutes, weekStart));
}

/**
 * The board of the week starting on `weekStart`: the asked metric descending (XP by default, or learning minutes), then name (case and
 * accents ignored); players with 0 of that metric are left out except the caller (`callerOwner`), who then stands last. Rank = 1-based
 * position. `rows` are the first BOARD_MAX_ROWS, `me` is the caller wherever they stand (null when no entry has that owner). Every row
 * carries both figures. Never throws.
 */
export function rankBoard(entries: BoardEntry[], weekStart: string, callerOwner: string, metric: BoardMetric = 'xp'): BoardRanking {
  const value = (e: { xp: number; minutes: number }) => (metric === 'time' ? e.minutes : e.xp);
  const ranked = entries
    .map((e) => ({ owner: e.owner, name: e.name, xp: weekXp(e.dailyXp, weekStart), minutes: weekMinutes(e.dailyMinutes, weekStart) }))
    .filter((e) => value(e) > 0 || e.owner === callerOwner)
    .sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0));
  const rows = ranked.slice(0, BOARD_MAX_ROWS).map((e, i) => ({ rank: i + 1, name: e.name, xp: e.xp, minutes: e.minutes, me: e.owner === callerOwner }));
  const at = ranked.findIndex((e) => e.owner === callerOwner);
  return { rows, me: at < 0 ? null : { rank: at + 1, xp: ranked[at].xp, minutes: ranked[at].minutes, name: ranked[at].name } };
}

// Anonymous funnel counters (POST /api/event): daily totals per shared-link label and step, no identifier, no address.
export const FUNNEL_EVENTS = ['site', 'open', 'start', 'cards5', 'account', 'return'] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];
export const FUNNEL_SRC_DEFAULT = 'direct';
export const FUNNEL_SRC_OVERFLOW = 'other';
export const FUNNEL_MAX_SRC_PER_DAY = 40; // distinct src values stored per UTC day; a new one beyond it is counted as 'other'
export const FUNNEL_MAX_EVENTS_PER_DAY = 20_000; // sum of counts per UTC day; beyond it events are dropped (answer stays 200)

/** The link label: 1-24 of a-z, 0-9, '-' as is, anything else (missing, wrong type, uppercase, too long) is 'direct'. */
export function parseFunnelSrc(raw: unknown): string {
  return typeof raw === 'string' && /^[a-z0-9-]{1,24}$/.test(raw) ? raw : FUNNEL_SRC_DEFAULT;
}

export function parseFunnelEvent(body: unknown): { event: FunnelEvent; src: string } | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { event, src } = body as Record<string, unknown>;
  const known = FUNNEL_EVENTS.find((e) => e === event);
  return known ? { event: known, src: parseFunnelSrc(src) } : null;
}

export type FunnelRow = { day: string; src: string; event: string; count: number };
export type FunnelStat = { src: string; site: number; open: number; start: number; cards5: number; account: number; return: number; firstDay: string; lastDay: string };

/** The funnel rows as one line per src (counts summed over all days), the most opens first, then by src. */
export function toFunnelStats(rows: FunnelRow[]): FunnelStat[] {
  const bySrc = new Map<string, FunnelStat>();
  for (const r of rows) {
    const known = FUNNEL_EVENTS.find((e) => e === r.event);
    if (!known) continue;
    let s = bySrc.get(r.src);
    if (!s) {
      s = { src: r.src, site: 0, open: 0, start: 0, cards5: 0, account: 0, return: 0, firstDay: r.day, lastDay: r.day };
      bySrc.set(r.src, s);
    }
    s[known] += r.count;
    if (r.day < s.firstDay) s.firstDay = r.day;
    if (r.day > s.lastDay) s.lastDay = r.day;
  }
  return [...bySrc.values()].sort((a, b) => b.open - a.open || (a.src < b.src ? -1 : a.src > b.src ? 1 : 0));
}

// News (PLAN-kozosseg.md): what the owner writes on /admin. English is required, the other languages may be left out.
export const NEWS_LIST_MAX = 20;
export const NEWS_TITLE_MAX = 120;
export const NEWS_BODY_MAX = 4000;
const NEWS_LANGS = ['en', 'hu', 'es', 'de'] as const;
export type NewsTexts = Partial<Record<(typeof NEWS_LANGS)[number], { title: string; body: string }>>;

/** The texts of a POST /api/admin/news body, trimmed, or null (-> bad_input): nothing is ever cut short silently. */
export function parseNewsTexts(body: unknown): NewsTexts | null {
  const texts = (body as { texts?: unknown } | null)?.texts;
  if (typeof texts !== 'object' || texts === null) return null;
  const out: NewsTexts = {};
  for (const lang of NEWS_LANGS) {
    const entry = (texts as Record<string, unknown>)[lang];
    if (entry === undefined) continue;
    if (typeof entry !== 'object' || entry === null) return null;
    const { title = '', body: text = '' } = entry as { title?: unknown; body?: unknown };
    if (typeof title !== 'string' || typeof text !== 'string') return null;
    const t = title.trim();
    const b = text.trim();
    if (!t && !b) continue; // a language left empty
    if (!t || !b || t.length > NEWS_TITLE_MAX || b.length > NEWS_BODY_MAX) return null;
    out[lang] = { title: t, body: b };
  }
  return out.en ? out : null;
}

/** The `?id=` of DELETE /api/admin/news, or null when it is not a positive whole number. */
export function parseNewsId(raw: string | null): number | null {
  if (raw === null || !/^[1-9][0-9]*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

// Forum (PLAN-kozosseg.md): topics and replies under a chosen nick. Times are epoch ms, days are UTC.
export const FORUM_TOPICS_PER_PAGE = 30;
export const FORUM_POSTS_PER_PAGE = 50;
export const FORUM_TITLE_MIN = 3;
export const FORUM_TITLE_MAX = 100;
export const FORUM_BODY_MAX = 2000;
export const FORUM_MESSAGES_PER_ACCOUNT = 20; // per day, topics and replies together
export const FORUM_MESSAGES_PER_IP = 40;
export const FORUM_REPORTS_PER_DAY = 20;
export const FORUM_MESSAGES_ALL = 500; // per day over everybody, the owner's not counted
export const FORUM_NICK_TRIES_PER_ACCOUNT = 10;
export const FORUM_NICK_TRIES_PER_IP = 40;
export const FORUM_REQUEST_MAX_BYTES = 32 * 1024;
const FORUM_TITLE_RAW_MAX = 400; // checked before NFC and trim
const FORUM_BODY_RAW_MAX = 8000;
export const FORUM_ADMIN_MAX = 100;
export const FORUM_ADMIN_BANS_MAX = 200;
export const FORUM_OFFICIAL_NICK = 'Kimacha';

export type ForumKind = 'topic' | 'post';

/** An id or page number of a JSON body: a non-negative whole number, else null. */
export function parseForumId(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
}

/** An id or page number of a query string: plain digits only, else null. */
export function parseForumNumber(raw: string | null): number | null {
  return raw !== null && /^(0|[1-9][0-9]*)$/.test(raw) ? parseForumId(Number(raw)) : null;
}

/** `?page=`: 0 when absent; null when it is not a plain number (or too large to count rows with). */
export function parseForumPage(raw: string | null): number | null {
  if (raw === null) return 0;
  const page = parseForumNumber(raw);
  return page !== null && Number.isSafeInteger(page * FORUM_POSTS_PER_PAGE) ? page : null;
}

export function parseForumKind(raw: unknown): ForumKind | null {
  return raw === 'topic' || raw === 'post' ? raw : null;
}

// NFC and trimmed; null when a length is off, when nothing in it can be seen, or when it holds a control character other than
// newline and tab, or a character that turns the reading direction around.
function forumText(raw: unknown, rawMax: number, min: number, max: number): string | null {
  if (typeof raw !== 'string' || raw.length > rawMax) return null;
  const text = raw.replace(/\r\n/g, '\n').normalize('NFC').trim();
  if (text.length < min || text.length > max || /[^\P{Cc}\n\t]|[\u202A-\u202E\u2066-\u2069]/u.test(text)) return null;
  // a letter, digit, punctuation or emoji; the ignorable ones (e.g. the Hangul filler) are letters that show nothing
  return /[\p{L}\p{N}\p{P}\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(text.replace(/\p{Default_Ignorable_Code_Point}/gu, '')) ? text : null;
}

/** A topic title: one line. */
export function parseForumTitle(raw: unknown): string | null {
  const title = forumText(raw, FORUM_TITLE_RAW_MAX, FORUM_TITLE_MIN, FORUM_TITLE_MAX);
  return title !== null && !/[\n\t\u2028\u2029]/.test(title) ? title : null;
}

export function parseForumBody(raw: unknown): string | null {
  return forumText(raw, FORUM_BODY_RAW_MAX, 1, FORUM_BODY_MAX);
}

// Letters that carry their mark inside, so NFKD does not take it off.
const PLAIN_LETTERS: Record<string, string> = { 'ı': 'i', 'ĸ': 'k', 'ł': 'l', 'ø': 'o', 'đ': 'd' };
// What reads like another letter, for the reserved words only.
const LOOK_ALIKES: Record<string, string> = { '0': 'o', '1': 'i', l: 'i', '3': 'e', '4': 'a', '5': 's' };

/** A name without case, accents and everything that is not a letter or digit: what two look-alikes share. */
export function foldNick(nick: string): string {
  return nick
    .normalize('NFKD')
    .toUpperCase()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]|\p{Lm}/gu, '')
    .replace(/[ıĸłøđ]/g, (c) => PLAIN_LETTERS[c]);
}

const skeleton = (folded: string): string => folded.replace(/[01l345]/g, (c) => LOOK_ALIKES[c]);

/** The nick as shown and the key that must be unique, or null when it breaks the nick rule (-> bad_input). */
export function parseForumNick(body: unknown): { nick: string; key: string } | null {
  const raw = asRecord(body)?.nick;
  if (typeof raw !== 'string') return null;
  const nick = displayName(raw);
  // Latin letters up to U+017F and Ș ș Ț ț only: another alphabet has letters that look the same
  if (!isValidName(nick) || !/^(?:(?=\p{Script=Latin})(?=\p{L})[\u0041-\u017F\u0218-\u021B]|[0-9 ._-])+$/u.test(nick)) return null;
  const key = foldNick(nick);
  return key ? { nick, key } : null;
}

/** Whether the nick could pass for the owner or the app: with digits read as look-alike letters, and with them left out. */
export function isReservedNick(nick: string): boolean {
  const folded = foldNick(nick);
  return [folded, folded.replace(/\p{N}/gu, '')].map(skeleton).some(
    (name) => ['kimacha', 'admin'].some((word) => name.includes(skeleton(word))) || ['kalman', 'moderator'].some((word) => name === skeleton(word)),
  );
}

/** What the daily counters call an address: IPv4 as it is, IPv6 by its first 64 bits (one line gets a whole /64), ::ffff:a.b.c.d as IPv4. */
export function forumAddress(ip: string): string {
  if (!ip.includes(':')) return ip;
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  const hex = (a: string, b: string) => (Number(a) * 256 + Number(b)).toString(16);
  const text = ip.split('%')[0].replace(/\d+\.\d+\.\d+\.\d+$/, () => (dotted ? hex(dotted[1], dotted[2]) + ':' + hex(dotted[3], dotted[4]) : ''));
  const [head, tail] = text.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return ip;
  const n = groups.map((g) => parseInt(g, 16));
  if (n.slice(0, 5).every((g) => g === 0) && n[5] === 0xffff) return [n[6] >> 8, n[6] & 255, n[7] >> 8, n[7] & 255].join('.');
  return n.slice(0, 4).map((g) => g.toString(16)).join(':');
}
