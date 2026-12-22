// Client of the web forum (/api/forum*, cloud/forum.ts; the contract is in PLAN-kozosseg.md). Web only: on native no
// request ever goes out. Nothing here throws: every call answers { ok: true, data } or { ok: false, error }.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { loadSession, subscribeSession } from './session';
import { nameKey } from './validate';

export type ForumErrorCode =
  | 'network' | 'bad_input' | 'bad_token' | 'banned' | 'no_nick' | 'has_nick' | 'name_taken' | 'own_name'
  | 'has_replies' | 'not_found' | 'locked' | 'server';

export type ForumFailure = { ok: false; error: ForumErrorCode; retryAfterSec?: number };
export type ForumResult<T> = { ok: true; data: T } | ForumFailure;
export type ForumKind = 'topic' | 'post';

export interface ForumMessage {
  id: number;
  nick: string;
  official: boolean;
  createdAt: number;
  mine: boolean;
}
export interface ForumTopicRow extends ForumMessage {
  title: string;
  lastAt: number;
  replies: number;
}
export interface ForumTopic extends ForumMessage {
  title: string;
  body: string;
}
export interface ForumPost extends ForumMessage {
  body: string;
}
export interface ForumMe {
  nick: string | null;
  banned: boolean;
}

export const FORUM_TITLE_MIN = 3;
export const FORUM_TITLE_MAX = 100;
export const FORUM_BODY_MAX = 2000;

const SERVER_CODES: readonly ForumErrorCode[] = [
  'bad_input', 'bad_token', 'banned', 'no_nick', 'has_nick', 'name_taken', 'own_name', 'has_replies', 'not_found', 'locked',
];

async function call(path: string, token: string | null, method = 'GET', body?: unknown): Promise<ForumResult<any>> {
  if (Platform.OS !== 'web') return { ok: false, error: 'network' };
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { ok: false, error: 'network' };
  }
  let answer: any = null;
  try {
    answer = await res.json();
  } catch {
    // not JSON (e.g. a proxy error page): handled below as a server error
  }
  if (res.ok && answer && typeof answer === 'object') return { ok: true, data: answer };
  const code = SERVER_CODES.find((c) => c === answer?.error) ?? 'server';
  const retryAfterSec = typeof answer?.retryAfterSec === 'number' ? answer.retryAfterSec : undefined;
  return retryAfterSec === undefined ? { ok: false, error: code } : { ok: false, error: code, retryAfterSec };
}

const SERVER_ERROR: ForumFailure = { ok: false, error: 'server' };

// The elements of an answer, checked one by one: a broken one is left out, the rest is shown.
function toMessage(v: any): ForumMessage | null {
  if (!Number.isSafeInteger(v?.id) || v.id <= 0 || typeof v.nick !== 'string' || !Number.isFinite(v.createdAt)) return null;
  return { id: v.id, nick: v.nick, official: v.official === true, createdAt: v.createdAt, mine: v.mine === true };
}

function toRow(v: any): ForumTopicRow | null {
  const m = toMessage(v);
  if (!m || typeof v.title !== 'string' || !Number.isFinite(v.lastAt) || !Number.isSafeInteger(v.replies)) return null;
  return { ...m, title: v.title, lastAt: v.lastAt, replies: v.replies };
}

function toPost(v: any): ForumPost | null {
  const m = toMessage(v);
  return m && typeof v.body === 'string' ? { ...m, body: v.body } : null;
}

const list = <T>(raw: unknown[], to: (v: any) => T | null): T[] => raw.map(to).filter((i): i is T => i !== null);

export async function fetchTopics(token: string | null, page: number): Promise<ForumResult<{ topics: ForumTopicRow[]; more: boolean }>> {
  const res = await call(`/api/forum?page=${page}`, token);
  if (!res.ok) return res;
  if (!Array.isArray(res.data.topics)) return SERVER_ERROR;
  return { ok: true, data: { topics: list(res.data.topics, toRow), more: res.data.more === true } };
}

export async function fetchTopic(token: string | null, id: number, page: number): Promise<ForumResult<{ topic: ForumTopic; posts: ForumPost[]; more: boolean }>> {
  const res = await call(`/api/forum/topic?id=${id}&page=${page}`, token);
  if (!res.ok) return res;
  const head = toPost(res.data.topic);
  if (!head || typeof res.data.topic.title !== 'string' || !Array.isArray(res.data.posts)) return SERVER_ERROR;
  return { ok: true, data: { topic: { ...head, title: res.data.topic.title }, posts: list(res.data.posts, toPost), more: res.data.more === true } };
}

export async function fetchMe(token: string): Promise<ForumResult<ForumMe>> {
  const res = await call('/api/forum/me', token);
  if (!res.ok) return res;
  const { nick, banned } = res.data;
  if (nick !== null && typeof nick !== 'string') return SERVER_ERROR;
  return { ok: true, data: { nick, banned: banned === true } };
}

export async function postNick(token: string, nick: string): Promise<ForumResult<{ nick: string }>> {
  const res = await call('/api/forum/nick', token, 'POST', { nick });
  if (!res.ok) return res;
  return typeof res.data.nick === 'string' ? { ok: true, data: { nick: res.data.nick } } : SERVER_ERROR;
}

async function written(path: string, token: string, body: unknown): Promise<ForumResult<{ id: number }>> {
  const res = await call(path, token, 'POST', body);
  if (!res.ok) return res;
  return Number.isSafeInteger(res.data.id) ? { ok: true, data: { id: res.data.id } } : SERVER_ERROR;
}

export const postTopic = (token: string, title: string, body: string) => written('/api/forum/topic', token, { title, body });
export const postReply = (token: string, topicId: number, body: string) => written('/api/forum/post', token, { topicId, body });
export const reportItem = (token: string, kind: ForumKind, id: number) => call('/api/forum/report', token, 'POST', { kind, id });
export const deleteItem = (token: string, kind: ForumKind, id: number) => call(`/api/forum/item?kind=${kind}&id=${id}`, token, 'DELETE');

// What was typed and not sent yet. It outlives the field (topic to topic, News to Forum) and, through sessionStorage, the
// page reload that signing in again after an expired token takes. It belongs to the account it was typed under: signing in
// to another one drops it. The account name stays in this browser, it is in no request.
export const DRAFTS_KEY = 'kimacha.forum.drafts';
// stored beside the texts; no draft is called this
const ACCOUNT_KEY = '@account';

type Drafts = { account: string; texts: Record<string, string> };
/** A request under way for a draft, or how it was refused. */
export type SendState = { sending: boolean; failure: ForumFailure | null };

const NOT_SENDING: SendState = { sending: false, failure: null };
let drafts: Drafts | null = null;
let sends = new Map<string, SendState>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((cb) => cb());

function storedDrafts(): Drafts {
  const out: Drafts = { account: '', texts: {} };
  try {
    const stored = JSON.parse(sessionStorage.getItem(DRAFTS_KEY) ?? '{}');
    for (const [key, value] of Object.entries(stored)) {
      if (typeof value !== 'string') continue;
      if (key === ACCOUNT_KEY) out.account = value;
      else out.texts[key] = value;
    }
  } catch {
    // blocked site data or no sessionStorage: the drafts live for this page only
  }
  return out;
}

function save(next: Drafts): void {
  drafts = next;
  try {
    sessionStorage.setItem(DRAFTS_KEY, JSON.stringify(next.account ? { ...next.texts, [ACCOUNT_KEY]: next.account } : next.texts));
  } catch {
    // not stored: kept in memory
  }
}

// The drafts of whoever is signed in. With no session (an expired sign-in) they wait for their account.
function current(): Drafts {
  drafts ??= storedDrafts();
  const name = loadSession()?.name;
  if (name === undefined) return drafts;
  const account = nameKey(name);
  if (drafts.account !== account) {
    // typed before any account was known: it stays
    if (drafts.account) sends = new Map();
    save({ account, texts: drafts.account ? {} : drafts.texts });
  }
  return drafts;
}

// seen at the sign-in itself, not only when the forum is opened next
subscribeSession(() => {
  current();
});

export const getDraft = (key: string): string => current().texts[key] ?? '';

export function setDraft(key: string, value: string): void {
  const { account, texts } = current();
  const next = { ...texts };
  if (value) next[key] = value;
  else delete next[key];
  save({ account, texts: next });
  notify();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

export function useDraft(key: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(subscribe, () => getDraft(key), () => '');
  return [value, (next) => setDraft(key, next)];
}

function setSend(key: string, state: SendState): void {
  sends.set(key, state);
  notify();
}

/** One request at a time per draft, wherever its button is: null when one is already under way. */
export async function sendOnce<T>(key: string, request: () => Promise<ForumResult<T>>): Promise<ForumResult<T> | null> {
  if (sends.get(key)?.sending) return null;
  setSend(key, { sending: true, failure: null });
  const res = await request();
  setSend(key, { sending: false, failure: res.ok ? null : res });
  return res;
}

export function clearSendFailure(key: string): void {
  if (sends.get(key)?.failure) setSend(key, NOT_SENDING);
}

export const useSendState = (key: string): SendState =>
  useSyncExternalStore(subscribe, () => sends.get(key) ?? NOT_SENDING, () => NOT_SENDING);

/** Tests only: back to a fresh page life. */
export function resetForumDraftsForTests(): void {
  drafts = null;
  sends = new Map();
  listeners.clear();
}
