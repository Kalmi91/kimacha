// The client of the web forum (lib/cloud/forum.ts).
import { Platform } from 'react-native';

import {
  DRAFTS_KEY, deleteItem, fetchMe, fetchTopic, fetchTopics, getDraft, postNick, postReply, postTopic, reportItem,
  resetForumDraftsForTests, setDraft,
} from '../forum';
import { clearSession, saveSession } from '../session';

const realOS = Platform.OS;
const realFetch = global.fetch;
const realSession = (global as any).sessionStorage;
let stored: Map<string, string>;
let fetchMock: jest.Mock;
const answer = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
const row = { id: 1, title: 'Hello', nick: 'Ana', official: false, createdAt: 5, lastAt: 6, replies: 2, mine: false };

beforeEach(() => {
  Platform.OS = 'web';
  resetForumDraftsForTests();
  stored = new Map();
  (global as any).sessionStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) };
  fetchMock = jest.fn();
  global.fetch = fetchMock as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (global as any).sessionStorage = realSession;
});

it('reads the list without a token and leaves a broken topic out', async () => {
  fetchMock.mockResolvedValue(answer({ topics: [row, { id: 'x' }, null], more: true }));
  expect(await fetchTopics(null, 2)).toEqual({ ok: true, data: { topics: [row], more: true } });
  expect(fetchMock).toHaveBeenCalledWith('/api/forum?page=2', { method: 'GET', headers: {}, body: undefined });
});

it('reads a topic with the token and leaves a broken reply out', async () => {
  const msg = { id: 3, body: 'B', nick: 'Ana', official: false, createdAt: 5, mine: true };
  fetchMock.mockResolvedValue(answer({ topic: { ...msg, title: 'T' }, posts: [msg, { id: 4 }], more: false }));
  expect(await fetchTopic('tok', 3, 0)).toEqual({ ok: true, data: { topic: { ...msg, title: 'T' }, posts: [msg], more: false } });
  expect(fetchMock.mock.calls[0][0]).toBe('/api/forum/topic?id=3&page=0');
  expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer tok' });
});

it('sends each write to its route', async () => {
  fetchMock.mockResolvedValue(answer({ id: 9, nick: 'Ana' }));
  await postNick('tok', 'Ana');
  await postTopic('tok', 'Title', 'Body');
  await postReply('tok', 9, 'Body');
  await reportItem('tok', 'post', 4);
  await deleteItem('tok', 'topic', 9);
  expect(fetchMock.mock.calls.map(([url, init]) => [init.method, url, init.body])).toEqual([
    ['POST', '/api/forum/nick', JSON.stringify({ nick: 'Ana' })],
    ['POST', '/api/forum/topic', JSON.stringify({ title: 'Title', body: 'Body' })],
    ['POST', '/api/forum/post', JSON.stringify({ topicId: 9, body: 'Body' })],
    ['POST', '/api/forum/report', JSON.stringify({ kind: 'post', id: 4 })],
    ['DELETE', '/api/forum/item?kind=topic&id=9', undefined],
  ]);
});

it.each([
  [400, 'bad_input'], [400, 'own_name'], [401, 'bad_token'], [403, 'banned'], [404, 'not_found'],
  [409, 'no_nick'], [409, 'has_nick'], [409, 'name_taken'], [409, 'has_replies'],
] as const)('answers %i %s as that error', async (status, error) => {
  fetchMock.mockResolvedValue(answer({ error }, status));
  expect(await postReply('tok', 1, 'x')).toEqual({ ok: false, error });
});

it('keeps the wait of a daily limit, and names an unknown failure server or network', async () => {
  fetchMock.mockResolvedValueOnce(answer({ error: 'locked', retryAfterSec: 7200 }, 429));
  expect(await postReply('tok', 1, 'x')).toEqual({ ok: false, error: 'locked', retryAfterSec: 7200 });
  fetchMock.mockResolvedValueOnce(answer({ error: 'server_error' }, 500));
  expect(await fetchMe('tok')).toEqual({ ok: false, error: 'server' });
  fetchMock.mockRejectedValueOnce(new Error('offline'));
  expect(await fetchMe('tok')).toEqual({ ok: false, error: 'network' });
});

it('sends nothing on native', async () => {
  Platform.OS = 'android';
  expect(await fetchTopics('tok', 0)).toEqual({ ok: false, error: 'network' });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps drafts over a page reload and drops an emptied one', () => {
  setDraft('reply:1', 'half a sentence');
  resetForumDraftsForTests();
  expect(getDraft('reply:1')).toBe('half a sentence');
  setDraft('reply:1', '');
  expect(JSON.parse(stored.get(DRAFTS_KEY)!)).toEqual({});
});

it('keeps drafts with their account: back after an expired sign-in, gone for another one', () => {
  const local = new Map<string, string>();
  const real = (global as any).localStorage;
  (global as any).localStorage = { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k) };
  saveSession({ name: 'Ana', token: 'a' });
  setDraft('reply:1', 'mine');
  clearSession();
  resetForumDraftsForTests(); // the page reload
  saveSession({ name: ' ana ', token: 'a2' });
  expect(getDraft('reply:1')).toBe('mine');
  saveSession({ name: 'Bela', token: 'b' });
  expect(getDraft('reply:1')).toBe('');
  saveSession({ name: 'Ana', token: 'a3' });
  expect(getDraft('reply:1')).toBe('');
  (global as any).localStorage = real;
});
