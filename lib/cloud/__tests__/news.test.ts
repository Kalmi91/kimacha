// The client store of the news (lib/cloud/news.ts).
import { Platform } from 'react-native';

import { NEWS_SEEN_KEY, fetchNews, getNewsState, hasUnseenNews, loadNews, markNewsSeen, newsText, resetNewsForTests } from '../news';

const item = (id: number, texts: unknown = { en: { title: `T${id}`, body: 'B' } }) => ({ id, createdAt: 1000 + id, texts });
const answer = (items: unknown, ok = true) => ({ ok, json: async () => ({ items }) });

const realOS = Platform.OS;
const realFetch = global.fetch;
const realStorage = (global as any).localStorage;
let stored: Map<string, string>;
let fetchMock: jest.Mock;

beforeEach(() => {
  resetNewsForTests();
  Platform.OS = 'web';
  stored = new Map();
  (global as any).localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) };
  fetchMock = jest.fn();
  global.fetch = fetchMock as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (global as any).localStorage = realStorage;
});

it('a network error gives status error and no dot', async () => {
  fetchMock.mockRejectedValue(new Error('offline'));
  await loadNews();
  expect(getNewsState()).toEqual({ status: 'error', items: [] });
  expect(hasUnseenNews()).toBe(false);
});

it('an error answer is an error, and a later failed refresh keeps the list but drops the dot', async () => {
  fetchMock.mockResolvedValueOnce(answer([item(1)]));
  await loadNews();
  expect(hasUnseenNews()).toBe(true);
  fetchMock.mockResolvedValueOnce(answer(undefined, false));
  await loadNews();
  expect(getNewsState().status).toBe('error');
  expect(getNewsState().items).toHaveLength(1);
  expect(hasUnseenNews()).toBe(false);
});

it('leaves out malformed items and half-filled languages', async () => {
  fetchMock.mockResolvedValue(
    answer([item(3, { en: { title: 'T', body: 'B' }, hu: { title: 'Cím' } }), null, item(0), { id: 2 }, item(4, { hu: { title: 'a', body: 'b' } }), { ...item(5), createdAt: 'x' }]),
  );
  expect(await fetchNews()).toEqual([{ id: 3, createdAt: 1003, texts: { en: { title: 'T', body: 'B' } } }]);
});

it('shows the interface language, else English', async () => {
  fetchMock.mockResolvedValue(answer([item(1, { en: { title: 'New', body: 'b' }, hu: { title: 'Új', body: 'sz' } })]));
  const [first] = (await fetchNews())!;
  expect(newsText(first, 'hu').title).toBe('Új');
  expect(newsText(first, 'de').title).toBe('New');
});

it('is unseen until markNewsSeen, and again when a newer item comes', async () => {
  fetchMock.mockResolvedValueOnce(answer([item(2), item(1)]));
  await loadNews();
  expect(hasUnseenNews()).toBe(true);
  markNewsSeen();
  expect(hasUnseenNews()).toBe(false);
  expect(stored.get(NEWS_SEEN_KEY)).toBe('2');
  fetchMock.mockResolvedValueOnce(answer([item(3), item(2)]));
  await loadNews();
  expect(hasUnseenNews()).toBe(true);
});

it('does not throw where localStorage is blocked', async () => {
  const blocked = () => {
    throw new Error('blocked');
  };
  (global as any).localStorage = { getItem: blocked, setItem: blocked };
  fetchMock.mockResolvedValue(answer([item(1)]));
  await loadNews();
  expect(hasUnseenNews()).toBe(true);
  expect(() => markNewsSeen()).not.toThrow();
  expect(hasUnseenNews()).toBe(false);
});

it('sends no request on native', async () => {
  Platform.OS = 'android';
  await loadNews();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(getNewsState().status).toBe('idle');
});
