// The Kimacha web cloud: the Worker serves the static web build (`../dist`, the ASSETS binding) and the /api/* routes.
// All /api/* goes to one Durable Object (`KimachaUsers`), which keeps the accounts (name + PIN) and each account's progress
// payload in its SQLite storage. The API contract is in PLAN-web-felho.md. The Worker is built by wrangler (wrangler.toml
// `main`); the app does not import it. The owner's /admin page and /api/admin/stats (user list, no PIN or progress content)
// are guarded by the ADMIN_KEY secret.
import { DurableObject } from 'cloudflare:workers';
import { isValidNewPin, nameKey } from '../lib/cloud/validate';
import { ADMIN_PAGE } from './admin';
import { handleBooks } from './books';
import * as forum from './forum';
import { handleMove } from './move';
import { FORGET_SEC, MAX_NAME_FAILS, BOARD_JOINS_PER_DAY, BOARD_RETENTION_DAYS, NEWS_LIST_MAX, FUNNEL_MAX_EVENTS_PER_DAY, FUNNEL_MAX_SRC_PER_DAY, FUNNEL_SRC_OVERFLOW, FORUM_REQUEST_MAX_BYTES, NEW_ACCOUNTS_PER_DAY, PROGRESS_BODY_MAX_BYTES, SMALL_BODY_MAX_BYTES, adminAuthorized, afterBadPinForName, banSec, bearerToken, boardToday, clientIp, displayName, forumAddress, lockRemainingSec, mergeBoardMinutes, mergeBoardSections, parseBaseRev, parseBoardDays, parseBoardMetric, parseBoardMinutes, parseBoardName, parseBoardSections, parseFunnelEvent, parseLogin, parseNewsId, parseNewsTexts, parsePayload, parsePinChange, rankBoard, safeEqual, secondsToNextUtcDay, toAdminPlayers, toAdminStats, toFunnelStats, toHex, weekStartOf } from './logic';
import type { AdminPlayerRow, AdminUserRow, FunnelRow } from './logic';
import { CRASH_MAX_BODY_BYTES, CRASH_MAX_NEW_PER_DAY, CRASH_MAX_NOTICES_PER_DAY, CRASH_MAX_REPORTS_PER_DAY, CRASH_MAX_ROWS, CRASH_RETENTION_DAYS, crashNotice, crashSig, isAppDown, parseCrash } from './crash';
import type { Crash } from './crash';
import { fixFirst, parseCode, parseSteps, SCREEN_FIELDS, STEP_PLATFORMS, STEPS_BODY_MAX_BYTES, STEPS_KEEP_WEEKS, STEPS_MAX_WRITES_PER_DAY, TASK_FIELDS, toStepUse, TRAIL_KEEP_DAYS, weekStart, type StepUseRow, type TaskRow } from './steps';
import * as push from './push';
import { handleUpdates } from './updates';
import { handleWordArt } from './wordArt';

interface Env {
  ASSETS: Fetcher;
  USERS: DurableObjectNamespace<KimachaUsers>;
  // the audiobooks (books.ts) and the updates of the sideload app (updates.ts)
  BOOKS?: R2Bucket;
  // the key the sideload app sends for its updates. A secret; without it there are none.
  UPDATE_KEY?: string;
  ADMIN_KEY?: string;
  // where a new crash is announced (the feedback sheet's script). A secret, so that a local `wrangler dev` never writes there.
  CRASH_NOTIFY_URL?: string;
  // the owner's monitor (the felho-or Worker, entrypoint Jelzo): mails them when someone is guessing PINs. Missing in a local run.
  GUARD?: { guess(report: GuessReport): Promise<unknown> };
  // the move of the web app to a new address (move.ts): on only when both are set and differ
  APP_ORIGIN?: string;
  OLD_ORIGIN?: string;
}

// `address`: one address tried too often; `account`: one account from many addresses. No name and no address of the account in it.
type GuessReport = { app: 'Kimacha'; kind: 'address' | 'account'; fails: number; minutes?: number; from?: string };

type UserRow = {
  display_name: string;
  salt: string;
  pin_hash: string;
  payload: string | null;
  updated_at: string | null;
  fail_count: number;
  locked_until: number | null;
  rev: number;
  fail_since: number | null;
};

// Who a board call comes from: an account's web token (`u:` + name_key) or a device token of the app (`d:` + the token's hash).
type BoardCaller = { owner: string; key: string; name: string; web: boolean };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return toHex(b);
}

async function sha256Hex(text: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

// The body as JSON (null inside when it is not JSON: handled like a wrong one, bad_input), or null when it is larger than `max`. Content-Length may be missing or wrong, so the bytes are counted
// while they come in, and the reading stops at the limit.
async function readCappedJson(req: Request, max: number): Promise<{ body: unknown } | null> {
  if (Number(req.headers.get('Content-Length')) > max) return null;
  let text = '';
  if (req.body) {
    const reader = req.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { body: null };
  }
}

class BodyTooLarge extends Error {}

// readCappedJson for the routes that answer 413 too_large (KimachaUsers.fetch turns the error into it).
async function readJson(req: Request, max = SMALL_BODY_MAX_BYTES): Promise<unknown> {
  const read = await readCappedJson(req, max);
  if (!read) throw new BodyTooLarge();
  return read.body;
}

export class KimachaUsers extends DurableObject<Env> {
  // Logins run one after the other: the lock counter is read, the PIN hashed (an await), the counter written. Run in
  // parallel, a burst of guesses would all read the same count and never trip the lock.
  private queue: Promise<unknown> = Promise.resolve();
  // The crash reports of the day, counted in memory so that one over the limit costs no storage read.
  private crashDay = { day: '', reports: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(
      `CREATE TABLE IF NOT EXISTS users (
        name_key TEXT PRIMARY KEY, display_name TEXT NOT NULL, salt TEXT NOT NULL, pin_hash TEXT NOT NULL,
        payload TEXT, updated_at TEXT, fail_count INTEGER NOT NULL DEFAULT 0, locked_until INTEGER)`,
    );
    sql.exec('CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, name_key TEXT NOT NULL, created_at INTEGER NOT NULL)');
    // The wrong PINs of one address, over all names (banSec), `last_at` epoch ms; users.fail_count / locked_until count one name over all
    // addresses (MAX_NAME_FAILS). login_fails was the counter before it, per name and address.
    sql.exec('CREATE TABLE IF NOT EXISTS address_fails (ip TEXT PRIMARY KEY, count INTEGER NOT NULL, last_at INTEGER NOT NULL)');
    sql.exec('DROP TABLE IF EXISTS login_fails');
    // Migration: an older users table gets the columns below here, once each; its rows and payloads are untouched.
    // `rev` counts the saves of an account (PUT /api/progress is conditional on it), rows start at 0.
    // `fail_since` (epoch ms) is when the current window of the name-wide wrong-PIN count began (afterBadPinForName), NULL = none.
    const columns = new Set(sql.exec<{ name: string }>('PRAGMA table_info(users)').toArray().map((c) => c.name));
    if (!columns.has('rev')) sql.exec('ALTER TABLE users ADD COLUMN rev INTEGER NOT NULL DEFAULT 0');
    if (!columns.has('fail_since')) sql.exec('ALTER TABLE users ADD COLUMN fail_since INTEGER');
    // The weekly XP board (PLAN-rangsor.md). `daily_xp` is a JSON array of [date, tenths]. A device's raw token is never stored, only
    // its hash inside `owner`. `board_joins` counts the joins of one address per UTC day.
    sql.exec(
      `CREATE TABLE IF NOT EXISTS board (
        owner TEXT PRIMARY KEY, name_key TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, daily_xp TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL)`,
    );
    // `daily_minutes`: the learning minutes per day, a JSON array of [date, minutes], added later (the time ranking): a table made before
    // it gets the column here, and a row nobody pushed minutes to keeps '[]'.
    const boardColumns = new Set(sql.exec<{ name: string }>('PRAGMA table_info(board)').toArray().map((c) => c.name));
    if (!boardColumns.has('daily_minutes')) sql.exec("ALTER TABLE board ADD COLUMN daily_minutes TEXT NOT NULL DEFAULT '[]'");
    // `daily_sections`: the learning minutes per day and part of the app, a JSON array of [date, { section: minutes }]; only /admin reads it.
    if (!boardColumns.has('daily_sections')) sql.exec("ALTER TABLE board ADD COLUMN daily_sections TEXT NOT NULL DEFAULT '[]'");
    sql.exec('CREATE TABLE IF NOT EXISTS board_joins (ip TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, day))');
    // The accounts one address made per UTC day (NEW_ACCOUNTS_PER_DAY); past days are deleted with the next new account.
    sql.exec('CREATE TABLE IF NOT EXISTS signups (ip TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, day))');
    // An account that left the board (DELETE /api/board/me) stays off it: its next automatic push would otherwise put it back.
    sql.exec('CREATE TABLE IF NOT EXISTS board_optout (name_key TEXT PRIMARY KEY)');
    // Anonymous daily totals per shared-link label; no identifier, no address.
    sql.exec('CREATE TABLE IF NOT EXISTS funnel (day TEXT NOT NULL, src TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, src, event))');
    // The news the owner writes on /admin. AUTOINCREMENT: the client remembers the highest id it saw, so a deleted id never comes back.
    sql.exec('CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, texts TEXT NOT NULL)');
    forum.createForumTables(sql);
    // Crash reports (crash.ts): one row per distinct error and version, no identifier, no address. `day_count` counts on `last_day`.
    sql.exec(
      `CREATE TABLE IF NOT EXISTS crashes (
        sig TEXT PRIMARY KEY, version TEXT NOT NULL, platform TEXT NOT NULL, event TEXT NOT NULL, message TEXT NOT NULL, stack TEXT NOT NULL,
        count INTEGER NOT NULL, day_count INTEGER NOT NULL, first_day TEXT NOT NULL, last_day TEXT NOT NULL, notified_day TEXT)`,
    );
    // Where learners get stuck (steps.ts). Sums only, per week (its Monday), platform and `who` (language pair and level); `trails` holds the
    // steps in order of who said yes. `writes`: the rows written that day, for the daily limit. No rowid: one written row per task, not two.
    const counts = (fields: readonly string[]) => fields.map((f) => `${f} INTEGER NOT NULL`).join(', ');
    sql.exec(`CREATE TABLE IF NOT EXISTS step_tasks (week TEXT NOT NULL, platform TEXT NOT NULL, who TEXT NOT NULL, place TEXT NOT NULL, item TEXT NOT NULL, text TEXT NOT NULL, ${counts(TASK_FIELDS)}, PRIMARY KEY (week, platform, who, place, item)) WITHOUT ROWID`);
    sql.exec('CREATE TABLE IF NOT EXISTS step_wrongs (week TEXT NOT NULL, platform TEXT NOT NULL, place TEXT NOT NULL, item TEXT NOT NULL, wrong TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (week, platform, place, item, wrong)) WITHOUT ROWID');
    sql.exec(`CREATE TABLE IF NOT EXISTS step_screens (week TEXT NOT NULL, platform TEXT NOT NULL, who TEXT NOT NULL, item TEXT NOT NULL, text TEXT NOT NULL, ${counts(SCREEN_FIELDS)}, PRIMARY KEY (week, platform, who, item)) WITHOUT ROWID`);
    sql.exec(
      `CREATE TABLE IF NOT EXISTS step_use (
        day TEXT NOT NULL, platform TEXT NOT NULL, version TEXT NOT NULL, people INTEGER NOT NULL, week INTEGER NOT NULL, month INTEGER NOT NULL, first_seen INTEGER NOT NULL,
        writes INTEGER NOT NULL, PRIMARY KEY (day, platform, version)) WITHOUT ROWID`,
    );
    sql.exec('CREATE TABLE IF NOT EXISTS trails (code TEXT NOT NULL, at INTEGER NOT NULL, n INTEGER NOT NULL, platform TEXT NOT NULL, version TEXT NOT NULL, who TEXT NOT NULL, steps TEXT NOT NULL, PRIMARY KEY (code, at, n)) WITHOUT ROWID');
  }

  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      // the body is read before the queue: a slow sender must not hold up the others
      if (pathname === '/api/login') {
        if (req.method !== 'POST') return this.wrongMethod();
        const body = await readJson(req);
        return await this.serial(() => this.login(body, req));
      }
      if (pathname === '/api/pin') {
        if (req.method !== 'POST') return this.wrongMethod();
        const body = await readJson(req);
        return await this.serial(() => this.changePin(body, req));
      }
      if (pathname === '/api/progress') {
        if (req.method === 'GET') return this.getProgress(req);
        if (req.method === 'PUT') {
          if (this.authedKey(req) === null) return json({ error: 'bad_token' }, 401); // a stranger's large body is not read
          return this.putProgress(req, await readJson(req, PROGRESS_BODY_MAX_BYTES));
        }
        return this.wrongMethod();
      }
      if (pathname === '/api/logout') return req.method === 'POST' ? this.logout(req) : this.wrongMethod();
      if (pathname === '/api/board/join') {
        if (req.method !== 'POST') return this.wrongMethod();
        const body = await readJson(req);
        return await this.serial(() => this.boardJoin(body, req));
      }
      if (pathname === '/api/board/xp') return req.method === 'PUT' ? await this.putBoardXp(req, await readJson(req)) : this.wrongMethod();
      if (pathname === '/api/board/me') return req.method === 'DELETE' ? await this.deleteBoardMe(req) : this.wrongMethod();
      if (pathname === '/api/board') return req.method === 'GET' ? await this.getBoard(req) : this.wrongMethod();
      if (pathname === '/api/admin/stats') return req.method === 'GET' ? this.adminStats(req) : this.wrongMethod();
      if (pathname === '/api/event') return req.method === 'POST' ? this.funnelEvent(await readJson(req)) : this.wrongMethod();
      if (pathname === '/api/crash') return req.method === 'POST' ? await this.crashReport(req) : this.wrongMethod();
      if (pathname === '/api/steps') {
        if (req.method === 'POST') return this.addSteps(await readJson(req, STEPS_BODY_MAX_BYTES));
        if (req.method === 'DELETE') return this.deleteTrail(await readJson(req));
        return this.wrongMethod();
      }
      if (pathname === '/api/admin/steps') return req.method === 'GET' ? this.adminSteps(req) : this.wrongMethod();
      if (pathname === '/api/admin/trail') return req.method === 'GET' ? this.adminTrail(req) : this.wrongMethod();
      if (pathname === '/api/admin/crashes') return req.method === 'GET' ? this.adminCrashes(req) : this.wrongMethod();
      if (pathname === '/api/news') return req.method === 'GET' ? this.getNews() : this.wrongMethod();
      if (pathname === '/api/push/key') return req.method === 'GET' ? json({ key: (await this.serial(() => push.pushKey(this.pushSql()))).publicKey }) : this.wrongMethod();
      if (pathname === '/api/push') return req.method === 'POST' || req.method === 'DELETE' ? await this.pushReminder(req, await readJson(req)) : this.wrongMethod();
      if (pathname === '/api/admin/news') {
        if (req.method === 'POST') return this.postNews(req, await readJson(req));
        if (req.method === 'DELETE') return this.deleteNews(req);
        return this.wrongMethod();
      }
      const { searchParams: query } = new URL(req.url);
      const sql = this.ctx.storage.sql;
      if (pathname === '/api/forum') return req.method === 'GET' ? this.send(forum.listTopics(sql, this.authedKey(req), query)) : this.wrongMethod();
      if (pathname === '/api/forum/topic') {
        if (req.method === 'GET') return this.send(forum.getTopic(sql, this.authedKey(req), query));
        if (req.method === 'POST') return await this.forumWrite(req, (key, body) => forum.writeTopic(sql, key, clientIp(req.headers.get('CF-Connecting-IP')), body));
        return this.wrongMethod();
      }
      if (pathname === '/api/forum/me') {
        if (req.method !== 'GET') return this.wrongMethod();
        const key = this.authedKey(req);
        return key === null ? json({ error: 'bad_token' }, 401) : this.send(forum.forumMe(sql, key));
      }
      if (pathname === '/api/forum/nick') return req.method === 'POST' ? await this.forumWrite(req, (key, body) => forum.chooseNick(sql, key, clientIp(req.headers.get('CF-Connecting-IP')), body)) : this.wrongMethod();
      if (pathname === '/api/forum/post') {
        return req.method === 'POST' ? await this.forumWrite(req, (key, body) => forum.writePost(sql, key, clientIp(req.headers.get('CF-Connecting-IP')), body)) : this.wrongMethod();
      }
      if (pathname === '/api/forum/report') return req.method === 'POST' ? await this.forumWrite(req, (key, body) => forum.reportItem(sql, key, body)) : this.wrongMethod();
      if (pathname === '/api/forum/item') return req.method === 'DELETE' ? await this.forumWrite(req, (key) => forum.deleteOwnItem(sql, key, query)) : this.wrongMethod();
      if (pathname === '/api/admin/forum') return req.method === 'GET' ? await this.forumAdmin(req, () => forum.adminList(sql)) : this.wrongMethod();
      if (pathname === '/api/admin/forum/item') return req.method === 'DELETE' ? await this.forumAdmin(req, () => forum.adminDelete(sql, query)) : this.wrongMethod();
      if (pathname === '/api/admin/forum/clear') return req.method === 'POST' ? await this.forumAdmin(req, (body) => forum.adminClear(sql, body)) : this.wrongMethod();
      if (pathname === '/api/admin/forum/ban') {
        if (req.method === 'POST') return await this.forumAdmin(req, (body) => forum.adminBan(sql, body));
        if (req.method === 'DELETE') return await this.forumAdmin(req, () => forum.adminUnban(sql, query));
        return this.wrongMethod();
      }
      if (pathname === '/api/admin/forum/author') return req.method === 'DELETE' ? await this.forumAdmin(req, () => forum.adminDeleteAuthor(sql, query)) : this.wrongMethod();
      if (pathname === '/api/admin/forum/post') return req.method === 'POST' ? await this.forumAdmin(req, (body) => forum.adminPost(sql, body)) : this.wrongMethod();
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      if (e instanceof BodyTooLarge) return json({ error: 'too_large' }, 413);
      return json({ error: 'server_error' }, 500);
    }
  }

  // The daily reminder of one browser (push.ts): set or moved (POST), or taken back (DELETE).
  private async pushReminder(req: Request, body: unknown): Promise<Response> {
    const sql = this.pushSql();
    const reply = req.method === 'POST' ? push.subscribe(sql, this.address(req), body, Date.now()) : push.unsubscribe(sql, body);
    await this.planPush();
    return this.send(reply);
  }

  // The tables of push.ts are made at the first use of it.
  private pushSql(): SqlStorage {
    push.createPushTables(this.ctx.storage.sql);
    return this.ctx.storage.sql;
  }

  /** The alarm goes off when the next reminder is due. */
  private async planPush(): Promise<void> {
    const at = push.nextDue(this.ctx.storage.sql);
    if (at === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 1000));
  }

  async alarm(): Promise<void> {
    try {
      await push.sendDue(this.pushSql(), Date.now());
    } finally {
      await this.planPush();
    }
  }

  private wrongMethod(): Response {
    return json({ error: 'method_not_allowed' }, 405);
  }

  private send(reply: forum.Reply): Response {
    return json(reply.body, reply.status);
  }

  // A forum write: a web token only (a device token of the board is no account), one after the other.
  private async forumWrite(req: Request, job: (key: string, body: unknown) => forum.Reply): Promise<Response> {
    const read = await readCappedJson(req, FORUM_REQUEST_MAX_BYTES);
    if (!read) return json({ error: 'bad_input' }, 413);
    return this.serial(async () => {
      const key = this.authedKey(req);
      if (key === null) return json({ error: 'bad_token' }, 401);
      forum.purgeForumDays(this.ctx.storage.sql, Date.now());
      return this.send(job(key, read.body));
    });
  }

  private async forumAdmin(req: Request, job: (body: unknown) => forum.Reply): Promise<Response> {
    const read = await readCappedJson(req, FORUM_REQUEST_MAX_BYTES); // the size is checked before the key
    if (!read) return json({ error: 'bad_input' }, 413);
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    return this.serial(async () => {
      if (req.method !== 'GET') forum.purgeForumDays(this.ctx.storage.sql, Date.now());
      return this.send(job(read.body));
    });
  }

  private serial<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private newToken(key: string, now: number): string {
    const token = randomHex(32);
    this.ctx.storage.sql.exec('INSERT INTO tokens (token, name_key, created_at) VALUES (?, ?, ?)', token, key, now);
    return token;
  }

  // Wrong PINs ban the address they come from, over all names (banSec), so a stranger who knows only a name shuts himself out, not the
  // owner. All addresses together lock one name only at MAX_NAME_FAILS inside one window.
  // A device that already holds a token of this account (Authorization: Bearer) is not held back by either lock, and its
  // wrong PINs are not counted.
  private async login(body: unknown, req: Request): Promise<Response> {
    const input = parseLogin(body);
    if (!input) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const key = nameKey(input.name);
    const now = Date.now();
    const ip = this.address(req);
    const user = sql.exec<UserRow>('SELECT * FROM users WHERE name_key = ?', key).toArray()[0];

    if (!user) {
      // A PIN too long for a new account is one of the 6 to 8 digit ones (validate.ts): whoever typed it mistyped the name, and must not get an empty new account.
      if (!isValidNewPin(input.pin)) return json({ error: 'no_account' }, 404);
      if (this.boardOwnerOf(key)?.startsWith('d:')) return json({ error: 'name_taken' }, 409); // a device of the app already plays under this name
      const day = new Date(now).toISOString().slice(0, 10);
      sql.exec('DELETE FROM signups WHERE day < ?', day);
      const made = sql.exec<{ count: number }>('SELECT count FROM signups WHERE ip = ? AND day = ?', ip, day).toArray()[0]?.count ?? 0;
      if (made >= NEW_ACCOUNTS_PER_DAY) return json({ error: 'signup_limit', retryAfterSec: secondsToNextUtcDay(now) }, 429);
      sql.exec('INSERT INTO signups (ip, day, count) VALUES (?, ?, 1) ON CONFLICT (ip, day) DO UPDATE SET count = count + 1', ip, day);
      const salt = randomHex(16);
      const pinHash = await sha256Hex(salt + input.pin);
      const display = displayName(input.name);
      sql.exec('INSERT INTO users (name_key, display_name, salt, pin_hash) VALUES (?, ?, ?, ?)', key, display, salt, pinHash);
      return json({ token: this.newToken(key, now), displayName: display, created: true, payload: null, updatedAt: null, rev: 0 });
    }

    const refused = await this.checkPin(user, key, req, input.pin, now, this.authedKey(req) === key);
    if (refused) return refused;
    return json({ token: this.newToken(key, now), displayName: user.display_name, created: false, payload: user.payload, updatedAt: user.updated_at, rev: user.rev });
  }

  // The PIN against the account, behind the two locks above: null when it is right (the counter of the name is then cleared), else the
  // answer to send. `trusted`: neither held back by a lock nor counted.
  private async checkPin(user: UserRow, key: string, req: Request, pin: string, now: number, trusted: boolean): Promise<Response | null> {
    const sql = this.ctx.storage.sql;
    const ip = this.address(req);
    const row = sql.exec<{ count: number; last_at: number }>('SELECT count, last_at FROM address_fails WHERE ip = ?', ip).toArray()[0];
    const fails = row && now - row.last_at < FORGET_SEC * 1000 ? row.count : 0;
    if (!trusted) {
      const wait = Math.max(fails ? lockRemainingSec(row.last_at + banSec(fails) * 1000, now) : 0, lockRemainingSec(user.locked_until, now));
      if (wait > 0) return json({ error: 'locked', retryAfterSec: wait }, 429);
    }
    if (!safeEqual(await sha256Hex(user.salt + pin), user.pin_hash)) {
      if (!trusted) {
        const name = afterBadPinForName(user.fail_count, user.fail_since, now);
        sql.exec('UPDATE users SET fail_count = ?, locked_until = ?, fail_since = ? WHERE name_key = ?', name.failCount, name.lockedUntil, name.failSince, key);
        sql.exec('DELETE FROM address_fails WHERE last_at <= ?', now - FORGET_SEC * 1000);
        sql.exec('INSERT OR REPLACE INTO address_fails (ip, count, last_at) VALUES (?, ?, ?)', ip, fails + 1, now);
        const ban = banSec(fails + 1);
        if (ban > 0) this.reportGuess({ app: 'Kimacha', kind: 'address', fails: fails + 1, minutes: ban / 60, from: [ip, req.headers.get('CF-IPCountry')].filter(Boolean).join(', ') });
        if (name.lockedUntil !== null) this.reportGuess({ app: 'Kimacha', kind: 'account', fails: MAX_NAME_FAILS });
      }
      return json({ error: 'bad_pin' }, 401);
    }
    sql.exec('UPDATE users SET fail_count = 0, locked_until = NULL WHERE name_key = ?', key);
    return null;
  }

  // A new PIN for the signed-in account. It needs the current PIN too (a borrowed browser is not enough, and here the locks hold
  // for a signed-in device as well), and it signs out every other device: whoever got in with the old PIN is out.
  private async changePin(body: unknown, req: Request): Promise<Response> {
    const key = this.authedKey(req);
    if (key === null) return json({ error: 'bad_token' }, 401);
    const input = parsePinChange(body);
    if (!input) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const user = sql.exec<UserRow>('SELECT * FROM users WHERE name_key = ?', key).toArray()[0];
    if (!user) return json({ error: 'bad_token' }, 401);
    const refused = await this.checkPin(user, key, req, input.pin, Date.now(), false);
    if (refused) return refused;
    const salt = randomHex(16);
    const pinHash = await sha256Hex(salt + input.newPin);
    sql.exec('UPDATE users SET salt = ?, pin_hash = ? WHERE name_key = ?', salt, pinHash, key);
    sql.exec('DELETE FROM tokens WHERE name_key = ? AND token <> ?', key, bearerToken(req.headers.get('Authorization')));
    return json({});
  }

  /** Tells the owner that someone is guessing. A failure of it never reaches the sign-in. */
  private reportGuess(report: GuessReport): void {
    if (this.env.GUARD) this.ctx.waitUntil(this.env.GUARD.guess(report).catch((e: unknown) => console.error('guess report failed', e)));
  }

  /** What the counters call the caller's address: an IPv6 line counts as one, not as its 2^64 addresses. */
  private address(req: Request): string {
    return forumAddress(clientIp(req.headers.get('CF-Connecting-IP')));
  }

  /** The account key behind the request's bearer token, or null. */
  private authedKey(req: Request): string | null {
    const token = bearerToken(req.headers.get('Authorization'));
    if (!token) return null;
    const row = this.ctx.storage.sql.exec<{ name_key: string }>('SELECT name_key FROM tokens WHERE token = ?', token).toArray()[0];
    return row ? row.name_key : null;
  }

  private getProgress(req: Request): Response {
    const key = this.authedKey(req);
    if (key === null) return json({ error: 'bad_token' }, 401);
    const row = this.ctx.storage.sql
      .exec<{ payload: string | null; updated_at: string | null; rev: number }>('SELECT payload, updated_at, rev FROM users WHERE name_key = ?', key)
      .toArray()[0];
    if (!row) return json({ error: 'bad_token' }, 401);
    return json({ payload: row.payload, updatedAt: row.updated_at, rev: row.rev });
  }

  private putProgress(req: Request, body: unknown): Response {
    const key = this.authedKey(req);
    if (key === null) return json({ error: 'bad_token' }, 401);
    const parsed = parsePayload(body);
    if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
    const base = parseBaseRev(body);
    if (!base.ok) return json({ error: 'bad_input' }, 400);
    // Read and write in one synchronous run, so no other request lands between them. A body without `rev` (an old client)
    // writes unconditionally, as before; with `rev` the save only goes through when nothing was saved since that revision,
    // otherwise the current state comes back (409) for the client to merge.
    const sql = this.ctx.storage.sql;
    const cur = sql.exec<{ payload: string | null; updated_at: string | null; rev: number }>('SELECT payload, updated_at, rev FROM users WHERE name_key = ?', key).toArray()[0];
    if (!cur) return json({ error: 'bad_token' }, 401);
    if (base.rev !== null && base.rev !== cur.rev) return json({ error: 'conflict', payload: cur.payload, updatedAt: cur.updated_at, rev: cur.rev }, 409);
    const updatedAt = new Date().toISOString();
    const rev = cur.rev + 1;
    sql.exec('UPDATE users SET payload = ?, updated_at = ?, rev = ? WHERE name_key = ?', parsed.payload, updatedAt, rev, key);
    return json({ updatedAt, rev });
  }

  private logout(req: Request): Response {
    const token = bearerToken(req.headers.get('Authorization'));
    if (token === null || this.authedKey(req) === null) return json({ error: 'bad_token' }, 401);
    this.ctx.storage.sql.exec('DELETE FROM tokens WHERE token = ?', token);
    return json({});
  }

  /** The owner of the board row that holds this name key (`u:` account, `d:` device), or null. */
  private boardOwnerOf(key: string): string | null {
    return this.ctx.storage.sql.exec<{ owner: string }>('SELECT owner FROM board WHERE name_key = ?', key).toArray()[0]?.owner ?? null;
  }

  // The caller of a board route: a web token (tokens table) is an account, any other bearer token is a device if its hash is a
  // board owner. Null = 401 bad_token.
  private async boardCaller(req: Request): Promise<BoardCaller | null> {
    const token = bearerToken(req.headers.get('Authorization'));
    if (!token) return null;
    const sql = this.ctx.storage.sql;
    const key = this.authedKey(req);
    if (key !== null) {
      const user = sql.exec<{ display_name: string }>('SELECT display_name FROM users WHERE name_key = ?', key).toArray()[0];
      return user ? { owner: 'u:' + key, key, name: user.display_name, web: true } : null;
    }
    const row = sql.exec<{ owner: string; name_key: string; display_name: string }>('SELECT owner, name_key, display_name FROM board WHERE owner = ?', 'd:' + (await sha256Hex(token))).toArray()[0];
    return row ? { owner: row.owner, key: row.name_key, name: row.display_name, web: false } : null;
  }

  // Run first in the board routes that join, push or list. A row nobody pushed to for BOARD_RETENTION_DAYS goes ('u:' and 'd:' alike:
  // an account's row is back with its next push, a purged device's token is dead, 401), so a dead nickname does not block its name
  // for ever. The join counters of past days go too. board_optout stays: it is the account's own decision.
  private purgeBoard(now: number): void {
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM board WHERE updated_at < ?', new Date(now - BOARD_RETENTION_DAYS * 86_400_000).toISOString());
    sql.exec('DELETE FROM board_joins WHERE day < ?', new Date(now).toISOString().slice(0, 10));
  }

  // The name the other players see for an account: its forum nick, else "Player <number>". Never the account name, which is half
  // of the login. (The board row keeps the account name for /admin.) Null when there is no such account.
  private boardNameOf(key: string): string | null {
    return (
      this.ctx.storage.sql
        .exec<{ name: string }>("SELECT COALESCE(n.nick, 'Player ' || u.rowid) AS name FROM users u LEFT JOIN forum_names n ON n.name_key = u.name_key WHERE u.name_key = ?", key)
        .toArray()[0]?.name ?? null
    );
  }

  /** Whether this account left the board (DELETE /api/board/me) and has not come back (POST /api/board/join). */
  private optedOut(key: string): boolean {
    return this.ctx.storage.sql.exec('SELECT name_key FROM board_optout WHERE name_key = ?', key).toArray().length > 0;
  }

  // A device joins under a nickname, which lives in the same name space as the accounts and the other devices: a name never means
  // two players. Runs through serial() like login, so the name check and the insert cannot interleave with a login that creates the
  // same name. Only a join that goes through counts against the address's BOARD_JOINS_PER_DAY.
  // An account (valid web token, no name needed) that left comes back here: its opt-out goes, no token, no count.
  private async boardJoin(body: unknown, req: Request): Promise<Response> {
    const now = Date.now();
    this.purgeBoard(now);
    const accountKey = this.authedKey(req);
    if (accountKey !== null) {
      const name = this.boardNameOf(accountKey);
      if (name !== null) {
        this.ctx.storage.sql.exec('DELETE FROM board_optout WHERE name_key = ?', accountKey);
        return json({ displayName: name });
      }
    }
    const name = parseBoardName(body);
    if (name === null) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const key = nameKey(name);
    const day = new Date(now).toISOString().slice(0, 10);
    const ip = this.address(req);
    const token = randomHex(32);
    const owner = 'd:' + (await sha256Hex(token));
    const joined = sql.exec<{ count: number }>('SELECT count FROM board_joins WHERE ip = ? AND day = ?', ip, day).toArray()[0]?.count ?? 0;
    if (joined >= BOARD_JOINS_PER_DAY) return json({ error: 'locked', retryAfterSec: secondsToNextUtcDay(now) }, 429);
    if (sql.exec('SELECT name_key FROM users WHERE name_key = ?', key).toArray().length > 0 || this.boardOwnerOf(key) !== null) return json({ error: 'name_taken' }, 409);
    const display = displayName(name);
    sql.exec('INSERT INTO board (owner, name_key, display_name, daily_xp, updated_at) VALUES (?, ?, ?, ?, ?)', owner, key, display, '[]', new Date(now).toISOString());
    sql.exec('INSERT INTO board_joins (ip, day, count) VALUES (?, ?, 1) ON CONFLICT (ip, day) DO UPDATE SET count = count + 1', ip, day);
    return json({ token, displayName: display });
  }

  // The caller's days replace the stored ones. An account gets its row on the first push (name from users); a device's row exists
  // since the join, so a device whose row was deleted (DELETE /api/board/me) is refused above and writes nothing.
  private async putBoardXp(req: Request, body: unknown): Promise<Response> {
    const now = Date.now();
    this.purgeBoard(now);
    const caller = await this.boardCaller(req);
    if (!caller) return json({ error: 'bad_token' }, 401);
    const utcToday = new Date(now).toISOString().slice(0, 10);
    const days = parseBoardDays(body, utcToday);
    if (!days) return json({ error: 'bad_input' }, 400);
    if (caller.web && this.optedOut(caller.key)) return json({}); // left the board: the automatic push writes nothing
    const sql = this.ctx.storage.sql;
    const updatedAt = new Date(now).toISOString();
    // An old client sends no minutes (or junk): the stored ones stay, the XP push still succeeds.
    const minutes = parseBoardMinutes(body, utcToday);
    if (caller.web) {
      sql.exec(
        `INSERT INTO board (owner, name_key, display_name, daily_xp, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (owner) DO UPDATE SET daily_xp = excluded.daily_xp, updated_at = excluded.updated_at`,
        caller.owner,
        caller.key,
        caller.name,
        JSON.stringify(days),
        updatedAt,
      );
    } else {
      sql.exec('UPDATE board SET daily_xp = ?, updated_at = ? WHERE owner = ?', JSON.stringify(days), updatedAt, caller.owner);
    }
    if (minutes) {
      // minutes never go down: per day the larger of the stored and the pushed (XP above is replaced as before)
      const stored = sql.exec<{ daily_minutes: string }>('SELECT daily_minutes FROM board WHERE owner = ?', caller.owner).toArray()[0]?.daily_minutes ?? '[]';
      sql.exec('UPDATE board SET daily_minutes = ? WHERE owner = ?', JSON.stringify(mergeBoardMinutes(stored, minutes, utcToday)), caller.owner);
    }
    const sections = parseBoardSections(body, utcToday);
    if (sections) {
      const stored = sql.exec<{ daily_sections: string }>('SELECT daily_sections FROM board WHERE owner = ?', caller.owner).toArray()[0]?.daily_sections ?? '[]';
      sql.exec('UPDATE board SET daily_sections = ? WHERE owner = ?', JSON.stringify(mergeBoardSections(stored, sections, utcToday)), caller.owner);
    }
    return json({});
  }

  private async getBoard(req: Request): Promise<Response> {
    const now = Date.now();
    this.purgeBoard(now);
    const caller = await this.boardCaller(req);
    if (!caller) return json({ error: 'bad_token' }, 401);
    const utcToday = new Date(now).toISOString().slice(0, 10);
    const weekStart = weekStartOf(boardToday(new URL(req.url).searchParams.get('today'), utcToday));
    const entries = this.ctx.storage.sql
      .exec<{ owner: string; display_name: string; daily_xp: string; daily_minutes: string }>('SELECT owner, display_name, daily_xp, daily_minutes FROM board')
      .toArray()
      .map((r) => ({ owner: r.owner, name: r.owner.startsWith('u:') ? (this.boardNameOf(r.owner.slice(2)) ?? 'Player') : r.display_name, dailyXp: r.daily_xp, dailyMinutes: r.daily_minutes }));
    // `?metric=time` ranks by learning minutes; the answer says which metric it is (an old worker's answer has no `metric`).
    const metric = parseBoardMetric(new URL(req.url).searchParams.get('metric'));
    // An account that left sees the list but is not on it: `me` null, `left` true.
    if (caller.web && this.optedOut(caller.key)) return json({ weekStart, metric, ...rankBoard(entries, weekStart, caller.owner, metric), me: null, left: true });
    // An account that has not pushed yet has no row, but still sees itself: 0 XP, last.
    if (!entries.some((e) => e.owner === caller.owner)) entries.push({ owner: caller.owner, name: this.boardNameOf(caller.key) ?? caller.name, dailyXp: '[]', dailyMinutes: '[]' });
    return json({ weekStart, metric, ...rankBoard(entries, weekStart, caller.owner, metric) });
  }

  private async deleteBoardMe(req: Request): Promise<Response> {
    const caller = await this.boardCaller(req);
    if (!caller) return json({ error: 'bad_token' }, 401);
    this.ctx.storage.sql.exec('DELETE FROM board WHERE owner = ?', caller.owner);
    if (caller.web) this.ctx.storage.sql.exec('INSERT OR IGNORE INTO board_optout (name_key) VALUES (?)', caller.key); // else the next push would put the account back
    return json({});
  }

  private adminStats(req: Request): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const rows = this.ctx.storage.sql
      .exec<AdminUserRow>(
        `SELECT u.display_name, u.updated_at, u.payload, length(u.payload) AS payload_chars, COUNT(t.token) AS logins,
          MIN(t.created_at) AS first_login, MAX(t.created_at) AS last_login
        FROM users u LEFT JOIN tokens t ON t.name_key = u.name_key GROUP BY u.name_key`,
      )
      .toArray();
    const funnel = this.ctx.storage.sql.exec<FunnelRow>('SELECT day, src, event, count FROM funnel').toArray();
    const players = this.ctx.storage.sql.exec<AdminPlayerRow>("SELECT display_name, substr(owner, 1, 1) AS kind, daily_xp, daily_minutes, daily_sections, updated_at FROM board").toArray();
    return json({ users: toAdminStats(rows, new Date().toISOString().slice(0, 10)), players: toAdminPlayers(players), funnel: toFunnelStats(funnel) });
  }

  private getNews(): Response {
    const rows = this.ctx.storage.sql
      .exec<{ id: number; created_at: number; texts: string }>('SELECT id, created_at, texts FROM news ORDER BY id DESC LIMIT ?', NEWS_LIST_MAX)
      .toArray();
    return json({ items: rows.map((r) => ({ id: r.id, createdAt: r.created_at, texts: JSON.parse(r.texts) })) });
  }

  private postNews(req: Request, body: unknown): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const texts = parseNewsTexts(body);
    if (!texts) return json({ error: 'bad_input' }, 400);
    const createdAt = Date.now();
    const [row] = this.ctx.storage.sql.exec<{ id: number }>('INSERT INTO news (created_at, texts) VALUES (?, ?) RETURNING id', createdAt, JSON.stringify(texts)).toArray();
    return json({ id: row.id, createdAt });
  }

  private deleteNews(req: Request): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const id = parseNewsId(new URL(req.url).searchParams.get('id'));
    if (id === null) return json({ error: 'bad_input' }, 400);
    this.ctx.storage.sql.exec('DELETE FROM news WHERE id = ?', id);
    return json({});
  }

  // Counts one step for a shared-link label. Reads and stores nothing about the caller (no address, no header), and does not log.
  private funnelEvent(body: unknown): Response {
    const parsed = parseFunnelEvent(body);
    if (!parsed) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    const total = sql.exec<{ total: number | null }>('SELECT SUM(count) AS total FROM funnel WHERE day = ?', day).toArray()[0]?.total ?? 0;
    if (total >= FUNNEL_MAX_EVENTS_PER_DAY) return json({});
    let src = parsed.src;
    const known = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM funnel WHERE day = ? AND src = ?', day, src).toArray()[0]?.n ?? 0;
    if (known === 0) {
      const distinct = sql.exec<{ n: number }>('SELECT COUNT(DISTINCT src) AS n FROM funnel WHERE day = ?', day).toArray()[0]?.n ?? 0;
      if (distinct >= FUNNEL_MAX_SRC_PER_DAY) src = FUNNEL_SRC_OVERFLOW;
    }
    sql.exec('INSERT INTO funnel (day, src, event, count) VALUES (?, ?, ?, 1) ON CONFLICT(day, src, event) DO UPDATE SET count = count + 1', day, src, parsed.event);
    return json({});
  }

  // Reads and stores nothing about the caller (no address, no header), and does not log.
  private async crashReport(req: Request): Promise<Response> {
    const crash = parseCrash(await readJson(req, CRASH_MAX_BODY_BYTES));
    if (!crash) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    if (this.crashDay.day !== day) {
      // the first report of the day, or since this object started
      sql.exec('DELETE FROM crashes WHERE last_day < ?', new Date(now - CRASH_RETENTION_DAYS * 86_400_000).toISOString().slice(0, 10));
      const reports = sql.exec<{ total: number | null }>('SELECT SUM(day_count) AS total FROM crashes WHERE last_day = ?', day).toArray()[0]?.total ?? 0;
      this.crashDay = { day, reports };
    }
    if (this.crashDay.reports >= CRASH_MAX_REPORTS_PER_DAY) return json({});
    this.crashDay.reports += 1;
    const sig = crashSig(crash);
    if (sql.exec('SELECT sig FROM crashes WHERE sig = ?', sig).toArray().length === 0) {
      const { fresh, stored } = sql.exec<{ fresh: number; stored: number }>('SELECT COUNT(CASE WHEN first_day = ? THEN 1 END) AS fresh, COUNT(*) AS stored FROM crashes', day).toArray()[0];
      if (fresh >= CRASH_MAX_NEW_PER_DAY) return json({});
      if (stored >= CRASH_MAX_ROWS) sql.exec('DELETE FROM crashes WHERE sig = (SELECT sig FROM crashes ORDER BY last_day, count LIMIT 1)');
    }
    sql.exec(
      `INSERT INTO crashes (sig, version, platform, event, message, stack, count, day_count, first_day, last_day) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)
      ON CONFLICT (sig) DO UPDATE SET count = count + 1, day_count = CASE WHEN last_day = excluded.last_day THEN day_count + 1 ELSE 1 END, last_day = excluded.last_day`,
      sig,
      crash.version,
      crash.platform,
      crash.event,
      crash.message,
      crash.stack,
      day,
      day,
    );
    if (isAppDown(crash)) this.ctx.waitUntil(this.announceCrash(sig, crash, day));
    return json({});
  }

  // The maintainer hears about each crash once. One that did not get through (no address set, script down, day's limit) is tried again on its next report.
  private async announceCrash(sig: string, crash: Crash, day: string): Promise<void> {
    if (!this.env.CRASH_NOTIFY_URL) return;
    const sql = this.ctx.storage.sql;
    if (sql.exec<{ notified_day: string | null }>('SELECT notified_day FROM crashes WHERE sig = ?', sig).toArray()[0]?.notified_day !== null) return;
    const sent = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM crashes WHERE notified_day = ?', day).toArray()[0]?.n ?? 0;
    if (sent >= CRASH_MAX_NOTICES_PER_DAY) return;
    sql.exec('UPDATE crashes SET notified_day = ? WHERE sig = ?', day, sig); // before the request: two reports at once give one notice
    const ok = await fetch(this.env.CRASH_NOTIFY_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(crashNotice(crash, new Date())) }).then(
      async (res) => res.ok && ((await res.json().catch(() => null)) as { ok?: unknown } | null)?.ok !== false, // the script answers 200 with ok: false when it could not write the row
      () => false,
    );
    if (!ok) sql.exec('UPDATE crashes SET notified_day = NULL WHERE sig = ?', sig);
  }

  // Reads and stores nothing about the caller (no address, no header), and does not log.
  private addSteps(body: unknown): Response {
    const now = Date.now();
    const report = parseSteps(body, now);
    if (!report) return json({ error: 'bad_input' }, 400);
    const sql = this.ctx.storage.sql;
    const { platform, version, use, tasks, screens, trail } = report;
    const day = new Date(now).toISOString().slice(0, 10);
    const week = weekStart(day);
    const today = sql.exec<{ writes: number }>('SELECT writes FROM step_use WHERE day = ?', day).toArray();
    const writes = tasks.reduce((n, t) => n + 1 + t.wrongs.length, 0) + screens.length + (trail ? 1 : 0) + 1;
    if (today.reduce((sum, r) => sum + r.writes, 0) + writes > STEPS_MAX_WRITES_PER_DAY) return json({ error: 'busy' }, 503);
    if (today.length === 0) {
      for (const table of ['step_tasks', 'step_wrongs', 'step_screens']) sql.exec(`DELETE FROM ${table} WHERE week < ?`, weekStart(day, STEPS_KEEP_WEEKS));
      sql.exec('DELETE FROM trails WHERE at < ?', now - TRAIL_KEEP_DAYS * 86_400_000);
    }
    /** Adds a row's counts to its sums. */
    const add = (table: string, keys: Record<string, string>, fields: readonly string[], row: Record<string, unknown>, text?: string) => {
      const names = [...Object.keys(keys), ...(text === undefined ? [] : ['text']), ...fields];
      const sums = fields.map((f) => `${f} = ${f} + excluded.${f}`);
      if (text) sums.push('text = excluded.text');
      sql.exec(
        `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')}) ON CONFLICT (${Object.keys(keys).join(', ')}) DO UPDATE SET ${sums.join(', ')}`,
        ...Object.values(keys),
        ...(text === undefined ? [] : [text]),
        ...fields.map((f) => Number(row[f])),
      );
    };
    add('step_use', { day, platform, version }, ['people', 'week', 'month', 'first_seen', 'writes'], { people: use !== null, week: use?.week ?? false, month: use?.month ?? false, first_seen: use?.first ?? false, writes });
    for (const t of tasks) {
      add('step_tasks', { week, platform, who: t.who, place: t.place, item: t.item }, TASK_FIELDS, t, t.text);
      for (const [wrong, n] of t.wrongs) add('step_wrongs', { week, platform, place: t.place, item: t.item, wrong }, ['n'], { n });
    }
    for (const s of screens) add('step_screens', { week, platform, who: s.who, item: s.item }, SCREEN_FIELDS, s, s.text);
    if (trail) {
      const { n } = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM trails WHERE code = ? AND at = ?', trail.code, now).toArray()[0];
      sql.exec('INSERT INTO trails (code, at, n, platform, version, who, steps) VALUES (?, ?, ?, ?, ?, ?, ?)', trail.code, now, n, platform, version, trail.who, JSON.stringify(trail.steps));
    }
    return json({});
  }

  private deleteTrail(body: unknown): Response {
    const code = parseCode((body as { code?: unknown } | null)?.code);
    if (!code) return json({ error: 'bad_input' }, 400);
    this.ctx.storage.sql.exec('DELETE FROM trails WHERE code = ?', code);
    return json({});
  }

  // The last four weeks: what to fix first, how hard each part is, the tasks that go wrong, the screens people leave, and who said yes.
  private adminSteps(req: Request): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    const since = weekStart(day, 3);
    const sums = (fields: readonly string[]) => fields.map((f) => `SUM(${f}) AS ${f}`).join(', ');
    const all = sql
      .exec<TaskRow>(
        `SELECT platform, GROUP_CONCAT(DISTINCT who) AS who, place, item, MAX(text) AS text, ${sums(TASK_FIELDS)} FROM step_tasks WHERE week >= ?
        GROUP BY platform, place, item HAVING SUM(bad) > 0 ORDER BY bad DESC, quits DESC, item LIMIT 500`,
        since,
      )
      .toArray();
    /** With the wrong answer given most, and the share of wrong ones in the four weeks before (null: none then). */
    const detailed = (rows: TaskRow[]) =>
      rows.map((r) => {
        const key = [r.platform, r.place, r.item];
        const top = sql.exec<{ wrong: string; n: number }>('SELECT wrong, SUM(n) AS n FROM step_wrongs WHERE week >= ? AND platform = ? AND place = ? AND item = ? GROUP BY wrong ORDER BY n DESC, wrong LIMIT 1', since, ...key).toArray()[0];
        const old = sql.exec<{ good: number | null; bad: number | null }>('SELECT SUM(good) AS good, SUM(bad) AS bad FROM step_tasks WHERE week >= ? AND week < ? AND platform = ? AND place = ? AND item = ?', weekStart(day, 7), since, ...key).toArray()[0];
        const answers = (old?.good ?? 0) + (old?.bad ?? 0);
        return { ...r, wrong: top?.wrong ?? null, wrongCount: top?.n ?? null, before: answers ? (old?.bad ?? 0) / answers : null };
      });
    const perPlatform = <T extends { platform: string }>(rows: T[], max: number) => STEP_PLATFORMS.flatMap((p) => rows.filter((r) => r.platform === p).slice(0, max));
    return json({
      use: toStepUse(sql.exec<StepUseRow>('SELECT day, platform, people, week, month, first_seen AS first FROM step_use').toArray(), day),
      versions: sql.exec("SELECT platform, version, SUM(people) AS uses FROM step_use WHERE day >= ? AND people > 0 GROUP BY platform, version ORDER BY platform, uses DESC", weekStart(day)).toArray(),
      first: detailed(fixFirst(all)),
      levels: sql.exec("SELECT place, substr(who, -2) AS level, SUM(good) AS good, SUM(bad) AS bad FROM step_tasks WHERE week >= ? AND who != '' GROUP BY place, substr(who, -2) ORDER BY place, level", since).toArray(),
      tasks: detailed(perPlatform(all, 40)),
      screens: perPlatform(
        sql
          .exec<{ platform: string }>(`SELECT platform, item, MAX(text) AS text, ${sums(SCREEN_FIELDS)} FROM step_screens WHERE week >= ? GROUP BY platform, item ORDER BY quits DESC, item`, since)
          .toArray(),
        25,
      ),
      trails: sql.exec('SELECT code, MAX(platform) AS platform, MAX(at) AS last FROM trails GROUP BY code ORDER BY last DESC LIMIT 200').toArray(),
    });
  }

  // The latest steps of one code, oldest first.
  private adminTrail(req: Request): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const code = parseCode(new URL(req.url).searchParams.get('code'));
    if (!code) return json({ error: 'bad_input' }, 400);
    const rows = this.ctx.storage.sql.exec<{ steps: string }>('SELECT steps FROM trails WHERE code = ? ORDER BY at DESC, n DESC LIMIT 30', code).toArray();
    return json({ steps: rows.reverse().flatMap((r) => JSON.parse(r.steps) as unknown[]) });
  }

  private adminCrashes(req: Request): Response {
    if (!adminAuthorized(req.headers.get('Authorization'), this.env.ADMIN_KEY)) return json({ error: 'bad_token' }, 401);
    const items = this.ctx.storage.sql
      .exec('SELECT version, platform, event, message, stack, count, first_day AS firstDay, last_day AS lastDay, notified_day AS notifiedDay FROM crashes ORDER BY last_day DESC, count DESC')
      .toArray();
    return json({ items, notify: Boolean(this.env.CRASH_NOTIFY_URL) });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname === '/admin') {
      return new Response(ADMIN_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    }
    if (pathname.startsWith('/api/')) return env.USERS.get(env.USERS.idFromName('users')).fetch(req);
    const book = await handleBooks(req, env, caches.default);
    if (book) return book;
    const update = await handleUpdates(req, env);
    if (update) return update;
    const picture = await handleWordArt(req, env);
    if (picture) return picture;
    const moved = await handleMove(req, env);
    if (moved) return moved;
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
