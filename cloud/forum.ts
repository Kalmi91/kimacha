// The forum routes' work on the Durable Object's SQLite (PLAN-kozosseg.md). worker.ts routes here and checks the token or the
// admin key; `caller` is the name_key of a web token. A name_key never goes into an answer.
import { nameKey } from '../lib/cloud/validate';
import {
  foldNick, FORUM_ADMIN_BANS_MAX, FORUM_ADMIN_MAX, FORUM_MESSAGES_ALL, FORUM_MESSAGES_PER_ACCOUNT, FORUM_MESSAGES_PER_IP, FORUM_NICK_TRIES_PER_ACCOUNT, FORUM_NICK_TRIES_PER_IP,
  FORUM_OFFICIAL_NICK, FORUM_POSTS_PER_PAGE, FORUM_REPORTS_PER_DAY, FORUM_TOPICS_PER_PAGE, forumAddress, isReservedNick, parseForumBody, parseForumId,
  parseForumKind, parseForumNick, parseForumNumber, parseForumPage, parseForumTitle, secondsToNextUtcDay,
} from './logic';
import type { ForumKind } from './logic';

export type Reply = { status: number; body: unknown };

type Item = { name_key: string; official: number };

const ok = (body: unknown = {}): Reply => ({ status: 200, body });
const fail = (status: number, error: string): Reply => ({ status, body: { error } });
const badInput = (): Reply => fail(400, 'bad_input');
const notFound = (): Reply => fail(404, 'not_found');

export function createForumTables(sql: SqlStorage): void {
  sql.exec('CREATE TABLE IF NOT EXISTS forum_names (name_key TEXT PRIMARY KEY, nick TEXT NOT NULL, nick_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)');
  sql.exec(
    `CREATE TABLE IF NOT EXISTS forum_topics (id INTEGER PRIMARY KEY AUTOINCREMENT, name_key TEXT NOT NULL, official INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL)`,
  );
  sql.exec(
    `CREATE TABLE IF NOT EXISTS forum_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id INTEGER NOT NULL, name_key TEXT NOT NULL,
      official INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  );
  sql.exec('CREATE TABLE IF NOT EXISTS forum_reports (kind TEXT NOT NULL, item_id INTEGER NOT NULL, name_key TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (kind, item_id, name_key))');
  sql.exec('CREATE TABLE IF NOT EXISTS forum_bans (name_key TEXT PRIMARY KEY, created_at INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS forum_day (who TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (who, day))');
}

// Made with the first messages, not in the constructor: the fake SQL of cloudWorker.test.ts knows CREATE TABLE only.
function createForumIndexes(sql: SqlStorage): void {
  sql.exec('CREATE INDEX IF NOT EXISTS forum_posts_topic ON forum_posts (topic_id, id)');
  sql.exec('CREATE INDEX IF NOT EXISTS forum_topics_last ON forum_topics (last_at)');
}

const nickOf = (official: number, nick: string | null): string => (official ? FORUM_OFFICIAL_NICK : (nick ?? ''));
const isMine = (caller: string | null, item: Item): boolean => !item.official && item.name_key === caller;

export function listTopics(sql: SqlStorage, caller: string | null, query: URLSearchParams): Reply {
  const page = parseForumPage(query.get('page'));
  if (page === null) return badInput();
  const rows = sql
    .exec<Item & { id: number; title: string; created_at: number; last_at: number; nick: string | null; replies: number }>(
      `SELECT t.id, t.name_key, t.official, t.title, t.created_at, t.last_at, n.nick,
        (SELECT COUNT(*) FROM forum_posts p WHERE p.topic_id = t.id) AS replies
      FROM forum_topics t LEFT JOIN forum_names n ON n.name_key = t.name_key ORDER BY t.last_at DESC, t.id DESC LIMIT ? OFFSET ?`,
      FORUM_TOPICS_PER_PAGE + 1,
      page * FORUM_TOPICS_PER_PAGE,
    )
    .toArray();
  const topics = rows.slice(0, FORUM_TOPICS_PER_PAGE).map((t) => ({
    id: t.id, title: t.title, nick: nickOf(t.official, t.nick), official: !!t.official, createdAt: t.created_at, lastAt: t.last_at, replies: t.replies, mine: isMine(caller, t),
  }));
  return ok({ topics, more: rows.length > FORUM_TOPICS_PER_PAGE });
}

export function getTopic(sql: SqlStorage, caller: string | null, query: URLSearchParams): Reply {
  const id = parseForumNumber(query.get('id'));
  const page = parseForumPage(query.get('page'));
  if (id === null || page === null) return badInput();
  type Row = Item & { id: number; body: string; created_at: number; nick: string | null };
  const topic = sql
    .exec<Row & { title: string }>('SELECT t.id, t.name_key, t.official, t.title, t.body, t.created_at, n.nick FROM forum_topics t LEFT JOIN forum_names n ON n.name_key = t.name_key WHERE t.id = ?', id)
    .toArray()[0];
  if (!topic) return notFound();
  const rows = sql
    .exec<Row>(
      'SELECT p.id, p.name_key, p.official, p.body, p.created_at, n.nick FROM forum_posts p LEFT JOIN forum_names n ON n.name_key = p.name_key WHERE p.topic_id = ? ORDER BY p.id LIMIT ? OFFSET ?',
      id,
      FORUM_POSTS_PER_PAGE + 1,
      page * FORUM_POSTS_PER_PAGE,
    )
    .toArray();
  const shown = (r: Row) => ({ id: r.id, body: r.body, nick: nickOf(r.official, r.nick), official: !!r.official, createdAt: r.created_at, mine: isMine(caller, r) });
  return ok({ topic: { ...shown(topic), title: topic.title }, posts: rows.slice(0, FORUM_POSTS_PER_PAGE).map(shown), more: rows.length > FORUM_POSTS_PER_PAGE });
}

function nickFor(sql: SqlStorage, key: string): string | null {
  return sql.exec<{ nick: string }>('SELECT nick FROM forum_names WHERE name_key = ?', key).toArray()[0]?.nick ?? null;
}

function banned(sql: SqlStorage, key: string): boolean {
  return sql.exec('SELECT name_key FROM forum_bans WHERE name_key = ?', key).toArray().length > 0;
}

export function forumMe(sql: SqlStorage, caller: string): Reply {
  return ok({ nick: nickFor(sql, caller), banned: banned(sql, caller) });
}

/** Run first by every write: the counters (they hold addresses) do not outlive their day. */
export function purgeForumDays(sql: SqlStorage, now: number): void {
  sql.exec('DELETE FROM forum_day WHERE day < ?', new Date(now).toISOString().slice(0, 10));
}

// Counts one against every `who`, or against none and answers 429 when one of them is already at its limit.
function countToday(sql: SqlStorage, now: number, limits: [who: string, max: number][]): Reply | null {
  const day = new Date(now).toISOString().slice(0, 10);
  const full = limits.some(([who, max]) => (sql.exec<{ count: number }>('SELECT count FROM forum_day WHERE who = ? AND day = ?', who, day).toArray()[0]?.count ?? 0) >= max);
  if (full) return { status: 429, body: { error: 'locked', retryAfterSec: secondsToNextUtcDay(now) } };
  for (const [who] of limits) sql.exec('INSERT INTO forum_day (who, day, count) VALUES (?, ?, 1) ON CONFLICT (who, day) DO UPDATE SET count = count + 1', who, day);
  return null;
}

// Every try counts, the refused ones too: the answers tell which names are taken.
export function chooseNick(sql: SqlStorage, caller: string, ip: string, body: unknown): Reply {
  const full = countToday(sql, Date.now(), [
    ['n:' + caller, FORUM_NICK_TRIES_PER_ACCOUNT],
    ['nip:' + forumAddress(ip), FORUM_NICK_TRIES_PER_IP],
  ]);
  if (full) return full;
  const input = parseForumNick(body);
  if (!input) return badInput();
  const key = nameKey(input.nick);
  if (key === caller || input.key === foldNick(caller)) return fail(400, 'own_name'); // the account name is half of the login
  if (nickFor(sql, caller) !== null) return fail(409, 'has_nick');
  const taken =
    isReservedNick(input.nick) ||
    sql.exec('SELECT name_key FROM forum_names WHERE nick_key = ?', input.key).toArray().length > 0 ||
    sql.exec('SELECT name_key FROM users WHERE name_key = ?', key).toArray().length > 0;
  if (taken) return fail(409, 'name_taken');
  sql.exec('INSERT INTO forum_names (name_key, nick, nick_key, created_at) VALUES (?, ?, ?, ?)', caller, input.nick, input.key, Date.now());
  return ok({ nick: input.nick });
}

function topicInput(body: unknown): { title: string; body: string } | null {
  const rec = body as { title?: unknown; body?: unknown } | null;
  const title = parseForumTitle(rec?.title);
  const text = parseForumBody(rec?.body);
  return title === null || text === null ? null : { title, body: text };
}

function postInput(body: unknown): { topicId: number; body: string } | null {
  const rec = body as { topicId?: unknown; body?: unknown } | null;
  const topicId = parseForumId(rec?.topicId);
  const text = parseForumBody(rec?.body);
  return topicId === null || text === null ? null : { topicId, body: text };
}

const hasTopic = (sql: SqlStorage, id: number): boolean => sql.exec('SELECT id FROM forum_topics WHERE id = ?', id).toArray().length > 0;

function insertTopic(sql: SqlStorage, key: string, official: number, input: { title: string; body: string }, now: number): Reply {
  createForumIndexes(sql);
  const [row] = sql
    .exec<{ id: number }>('INSERT INTO forum_topics (name_key, official, title, body, created_at, last_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id', key, official, input.title, input.body, now, now)
    .toArray();
  return ok({ id: row.id });
}

function insertPost(sql: SqlStorage, key: string, official: number, input: { topicId: number; body: string }, now: number): Reply {
  const [row] = sql.exec<{ id: number }>('INSERT INTO forum_posts (topic_id, name_key, official, body, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id', input.topicId, key, official, input.body, now).toArray();
  sql.exec('UPDATE forum_topics SET last_at = ? WHERE id = ?', now, input.topicId);
  return ok({ id: row.id });
}

/** Why this account may not write a message, or null. */
function writeRefusal(sql: SqlStorage, caller: string): Reply | null {
  if (banned(sql, caller)) return fail(403, 'banned');
  return nickFor(sql, caller) === null ? fail(409, 'no_nick') : null;
}

const messageLimits = (caller: string, ip: string): [string, number][] => [
  ['u:' + caller, FORUM_MESSAGES_PER_ACCOUNT],
  ['ip:' + forumAddress(ip), FORUM_MESSAGES_PER_IP],
  ['all', FORUM_MESSAGES_ALL],
];

export function writeTopic(sql: SqlStorage, caller: string, ip: string, body: unknown): Reply {
  const refused = writeRefusal(sql, caller);
  if (refused) return refused;
  const input = topicInput(body);
  if (!input) return badInput();
  const now = Date.now();
  return countToday(sql, now, messageLimits(caller, ip)) ?? insertTopic(sql, caller, 0, input, now);
}

export function writePost(sql: SqlStorage, caller: string, ip: string, body: unknown): Reply {
  const refused = writeRefusal(sql, caller);
  if (refused) return refused;
  const input = postInput(body);
  if (!input) return badInput();
  if (!hasTopic(sql, input.topicId)) return notFound();
  const now = Date.now();
  return countToday(sql, now, messageLimits(caller, ip)) ?? insertPost(sql, caller, 0, input, now);
}

function itemOf(sql: SqlStorage, kind: ForumKind, id: number): Item | null {
  const table = kind === 'topic' ? 'forum_topics' : 'forum_posts';
  return sql.exec<Item>(`SELECT name_key, official FROM ${table} WHERE id = ?`, id).toArray()[0] ?? null;
}

/** `{ kind, id }` of a JSON body, or null. */
function bodyItem(body: unknown): { kind: ForumKind; id: number } | null {
  const rec = body as { kind?: unknown; id?: unknown } | null;
  const kind = parseForumKind(rec?.kind);
  const id = parseForumId(rec?.id);
  return kind === null || id === null ? null : { kind, id };
}

/** `?kind=&id=`, or null. */
function queryItem(query: URLSearchParams): { kind: ForumKind; id: number } | null {
  const kind = parseForumKind(query.get('kind'));
  const id = parseForumNumber(query.get('id'));
  return kind === null || id === null ? null : { kind, id };
}

export function reportItem(sql: SqlStorage, caller: string, body: unknown): Reply {
  if (banned(sql, caller)) return fail(403, 'banned');
  const target = bodyItem(body);
  if (!target) return badInput();
  const item = itemOf(sql, target.kind, target.id);
  if (!item) return notFound();
  if (item.official || item.name_key === caller) return badInput();
  if (sql.exec('SELECT item_id FROM forum_reports WHERE kind = ? AND item_id = ? AND name_key = ?', target.kind, target.id, caller).toArray().length > 0) return ok();
  const now = Date.now();
  const refused = countToday(sql, now, [['r:' + caller, FORUM_REPORTS_PER_DAY]]);
  if (refused) return refused;
  sql.exec('INSERT INTO forum_reports (kind, item_id, name_key, created_at) VALUES (?, ?, ?, ?)', target.kind, target.id, caller, now);
  return ok();
}

// A topic goes with all its replies; the reports go with what they report. After a reply, last_at is the newest remaining message.
function removeItem(sql: SqlStorage, kind: ForumKind, id: number): void {
  if (kind === 'topic') {
    sql.exec("DELETE FROM forum_reports WHERE kind = 'post' AND item_id IN (SELECT id FROM forum_posts WHERE topic_id = ?)", id);
    sql.exec('DELETE FROM forum_posts WHERE topic_id = ?', id);
    sql.exec('DELETE FROM forum_topics WHERE id = ?', id);
  } else {
    const topicId = sql.exec<{ topic_id: number }>('SELECT topic_id FROM forum_posts WHERE id = ?', id).toArray()[0]?.topic_id;
    sql.exec('DELETE FROM forum_posts WHERE id = ?', id);
    if (topicId !== undefined) {
      sql.exec('UPDATE forum_topics SET last_at = COALESCE((SELECT MAX(created_at) FROM forum_posts WHERE topic_id = ?), created_at) WHERE id = ?', topicId, topicId);
    }
  }
  sql.exec('DELETE FROM forum_reports WHERE kind = ? AND item_id = ?', kind, id);
}

export function deleteOwnItem(sql: SqlStorage, caller: string, query: URLSearchParams): Reply {
  const target = queryItem(query);
  if (!target) return badInput();
  const item = itemOf(sql, target.kind, target.id);
  if (!item || !isMine(caller, item)) return notFound();
  if (target.kind === 'topic' && sql.exec('SELECT id FROM forum_posts WHERE topic_id = ? AND name_key <> ?', target.id, caller).toArray().length > 0) return fail(409, 'has_replies');
  removeItem(sql, target.kind, target.id);
  return ok();
}

export function adminList(sql: SqlStorage): Reply {
  type Row = { kind: ForumKind; id: number; topic_id: number; title: string; body: string; nick: string | null; account: string | null; official: number; created_at: number; reports: number; banned: number };
  // the most reported and the newest, each once: a flood of new messages cannot push a reported one out, nor the other way round
  const rows = sql
    .exec<Row>(
      `WITH listed AS (
        SELECT i.kind, i.id, i.topic_id, i.title, i.body, n.nick, u.display_name AS account, i.official, i.created_at,
          (SELECT COUNT(*) FROM forum_reports r WHERE r.kind = i.kind AND r.item_id = i.id) AS reports,
          EXISTS (SELECT 1 FROM forum_bans b WHERE b.name_key = i.name_key) AS banned
        FROM (
          SELECT 'topic' AS kind, id, id AS topic_id, title, body, name_key, official, created_at FROM forum_topics
          UNION ALL
          SELECT 'post' AS kind, p.id, p.topic_id, t.title, p.body, p.name_key, p.official, p.created_at FROM forum_posts p JOIN forum_topics t ON t.id = p.topic_id
        ) i LEFT JOIN forum_names n ON n.name_key = i.name_key LEFT JOIN users u ON u.name_key = i.name_key
      )
      SELECT * FROM (SELECT * FROM listed WHERE reports > 0 ORDER BY reports DESC, created_at DESC, id DESC LIMIT ?)
      UNION
      SELECT * FROM (SELECT * FROM listed ORDER BY created_at DESC, id DESC LIMIT ?)
      ORDER BY reports DESC, created_at DESC, id DESC`,
      FORUM_ADMIN_MAX,
      FORUM_ADMIN_MAX,
    )
    .toArray();
  const items = rows.map((r) => ({
    kind: r.kind, id: r.id, topicId: r.topic_id, title: r.title, body: r.body, nick: nickOf(r.official, r.nick), account: r.account,
    official: !!r.official, createdAt: r.created_at, reports: r.reports, banned: !!r.banned,
  }));
  // the bans on their own: after adminDeleteAuthor no item is left to lift one by
  const bans = sql
    .exec<{ account: string; created_at: number }>(
      'SELECT COALESCE(u.display_name, b.name_key) AS account, b.created_at FROM forum_bans b LEFT JOIN users u ON u.name_key = b.name_key ORDER BY b.created_at DESC LIMIT ?',
      FORUM_ADMIN_BANS_MAX,
    )
    .toArray()
    .map((b) => ({ account: b.account, createdAt: b.created_at }));
  return ok({ items, bans });
}

export function adminDelete(sql: SqlStorage, query: URLSearchParams): Reply {
  const target = queryItem(query);
  if (!target) return badInput();
  removeItem(sql, target.kind, target.id);
  return ok();
}

// Everything the writer of this item has here: topics (with all replies), replies, the reports on them and by the writer, the
// day counters of the account and the nick. A ban stays.
export function adminDeleteAuthor(sql: SqlStorage, query: URLSearchParams): Reply {
  const target = queryItem(query);
  if (!target) return badInput();
  const item = itemOf(sql, target.kind, target.id);
  if (!item) return notFound();
  if (item.official) return badInput();
  const key = item.name_key;
  for (const { id } of sql.exec<{ id: number }>('SELECT id FROM forum_topics WHERE name_key = ?', key).toArray()) removeItem(sql, 'topic', id);
  for (const { id } of sql.exec<{ id: number }>('SELECT id FROM forum_posts WHERE name_key = ?', key).toArray()) removeItem(sql, 'post', id);
  sql.exec('DELETE FROM forum_reports WHERE name_key = ?', key);
  sql.exec('DELETE FROM forum_day WHERE who IN (?, ?, ?)', 'u:' + key, 'r:' + key, 'n:' + key);
  sql.exec('DELETE FROM forum_names WHERE name_key = ?', key);
  return ok();
}

export function adminClear(sql: SqlStorage, body: unknown): Reply {
  const target = bodyItem(body);
  if (!target) return badInput();
  sql.exec('DELETE FROM forum_reports WHERE kind = ? AND item_id = ?', target.kind, target.id);
  return ok();
}

function setBan(sql: SqlStorage, target: { kind: ForumKind; id: number } | null, ban: boolean): Reply {
  if (!target) return badInput();
  const item = itemOf(sql, target.kind, target.id);
  if (!item) return notFound();
  if (item.official) return badInput();
  if (ban) sql.exec('INSERT OR IGNORE INTO forum_bans (name_key, created_at) VALUES (?, ?)', item.name_key, Date.now());
  else sql.exec('DELETE FROM forum_bans WHERE name_key = ?', item.name_key);
  return ok();
}

export const adminBan = (sql: SqlStorage, body: unknown): Reply => setBan(sql, bodyItem(body), true);
// `?account=<name>` from the list of bans, or `?kind=&id=` from a message.
export function adminUnban(sql: SqlStorage, query: URLSearchParams): Reply {
  const account = query.get('account');
  if (account === null) return setBan(sql, queryItem(query), false);
  const key = nameKey(account);
  if (!banned(sql, key)) return notFound();
  sql.exec('DELETE FROM forum_bans WHERE name_key = ?', key);
  return ok();
}

// The owner's message: a reply when the body names a topic, else a new topic. No daily limit.
export function adminPost(sql: SqlStorage, body: unknown): Reply {
  const now = Date.now();
  if ((body as { topicId?: unknown } | null)?.topicId === undefined) {
    const topic = topicInput(body);
    return topic ? insertTopic(sql, '', 1, topic, now) : badInput();
  }
  const post = postInput(body);
  if (!post) return badInput();
  return hasTopic(sql, post.topicId) ? insertPost(sql, '', 1, post, now) : notFound();
}
