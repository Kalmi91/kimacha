// A play-through of the Community tab's Forum half against a small fake of the server.

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('@/lib/screenFeedback', () => {
  const { Text } = require('react-native');
  return function Feedback({ currentCard }: { currentCard: string }) {
    return <Text testID="feedback">{currentCard}</Text>;
  };
});

import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import CommunityScreen from '@/components/community/CommunityScreen';
import { resetForumDraftsForTests } from '@/lib/cloud/forum';
import { resetGuestStateForTests, subscribeSignInRequests } from '@/lib/cloud/guest';
import { hasUnseenNews, resetNewsForTests } from '@/lib/cloud/news';
import { SESSION_KEY, clearSession, loadSession, saveSession } from '@/lib/cloud/session';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(12);
const realOS = Platform.OS;
const realFetch = global.fetch;
const realLocation = (window as any).location;
const realLocal = (global as any).localStorage;
const realSession = (global as any).sessionStorage;

const storage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
};

type Msg = { id: number; nick: string; official: boolean; createdAt: number; mine: boolean; body: string };
type Topic = Msg & { title: string; posts: Msg[] };
let server: {
  topics: Topic[];
  nick: string | null;
  banned: boolean;
  offline: boolean;
  fail: { status: number; error: string; retryAfterSec?: number } | null; // the answer of the next write
  nextId: number;
};
let calls: string[];
// while set, the answer of a write (`hold`) or of the news (`holdNews`) waits for it
let hold: Promise<void> | null;
let holdNews: Promise<void> | null;
let news: unknown[];
let reload: jest.Mock;

const msg = (id: number, nick: string, body: string, mine = false): Msg => ({ id, nick, body, mine, official: nick === 'Kimacha', createdAt: 1000 + id });
const topic = (id: number, title: string, m: Msg, posts: Msg[] = []): Topic => ({ ...m, id, title, posts });
const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });

async function fakeFetch(url: string, init: { method?: string; body?: string } = {}) {
  const method = init.method ?? 'GET';
  calls.push(`${method} ${url}`);
  if (url === '/api/news') {
    await holdNews;
    return reply({ items: news });
  }
  if (method !== 'GET') await hold;
  if (server.offline) throw new Error('offline');
  const [path, query] = url.split('?');
  const q = new URLSearchParams(query);
  const body = init.body ? JSON.parse(init.body) : {};
  if (method !== 'GET' && server.fail) {
    const { status, ...answer } = server.fail;
    server.fail = null;
    return reply(answer, status);
  }
  if (path === '/api/forum') {
    const page = Number(q.get('page'));
    const rows = server.topics.map(({ posts, body: _, ...t }) => ({ ...t, lastAt: t.createdAt, replies: posts.length }));
    return reply({ topics: rows.slice(page * 2, page * 2 + 2), more: rows.length > (page + 1) * 2 });
  }
  if (path === '/api/forum/topic' && method === 'GET') {
    const found = server.topics.find((t) => t.id === Number(q.get('id')));
    if (!found) return reply({ error: 'not_found' }, 404);
    const { posts, ...head } = found;
    const page = Number(q.get('page'));
    return reply({ topic: head, posts: posts.slice(page * 2, page * 2 + 2), more: posts.length > (page + 1) * 2 });
  }
  if (path === '/api/forum/me') return reply({ nick: server.nick, banned: server.banned });
  if (path === '/api/forum/nick') {
    if (body.nick === 'Taken') return reply({ error: 'name_taken' }, 409);
    if (body.nick === 'Ana') return reply({ error: 'own_name' }, 400);
    server.nick = body.nick;
    return reply({ nick: body.nick });
  }
  if (path === '/api/forum/topic') {
    const id = server.nextId++;
    server.topics.unshift(topic(id, body.title, msg(id, server.nick!, body.body, true)));
    return reply({ id });
  }
  if (path === '/api/forum/post') {
    const id = server.nextId++;
    server.topics.find((t) => t.id === body.topicId)!.posts.push(msg(id, server.nick!, body.body, true));
    return reply({ id });
  }
  if (path === '/api/forum/item') {
    const id = Number(q.get('id'));
    if (q.get('kind') === 'topic') server.topics = server.topics.filter((t) => t.id !== id);
    else server.topics.forEach((t) => (t.posts = t.posts.filter((p) => p.id !== id)));
  }
  return reply({});
}

beforeEach(() => {
  Platform.OS = 'web';
  reload = jest.fn();
  (window as any).location = { search: '', reload };
  (global as any).localStorage = storage();
  (global as any).sessionStorage = storage();
  resetNewsForTests();
  resetForumDraftsForTests();
  resetGuestStateForTests();
  clearSession();
  calls = [];
  hold = null;
  holdNews = null;
  news = [];
  server = {
    topics: [topic(1, 'First topic', msg(1, 'Bela', 'Hello all'), [msg(2, 'Kimacha', 'Welcome')])],
    nick: null,
    banned: false,
    offline: false,
    fail: null,
    nextId: 10,
  };
  global.fetch = fakeFetch as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (window as any).location = realLocation;
  (global as any).localStorage = realLocal;
  (global as any).sessionStorage = realSession;
});

const signedIn = () => saveSession({ name: 'Ana', token: 'tok' });
const forumCalls = () => calls.filter((c) => c.includes('/api/forum'));

async function show() {
  const view = render(<ThemeProvider><CommunityScreen /></ThemeProvider>);
  await flush();
  const press = async (testID: string) => {
    await act(async () => {
      fireEvent.press(view.getByTestId(testID));
    });
    await flush();
  };
  const type = async (testID: string, text: string) => {
    await act(async () => {
      fireEvent.changeText(view.getByTestId(testID), text);
    });
  };
  const value = (testID: string) => view.getByTestId(testID).props.value;
  return { view, press, type, value };
}

it('sends no forum request before the Forum half is opened, and keeps one feedback button', async () => {
  const { view, press } = await show();
  expect(forumCalls()).toEqual([]);
  expect(view.getAllByTestId('feedback')).toHaveLength(1);
  expect(view.getByTestId('feedback').props.children).toBe('community');
  await press('community-half-forum');
  expect(view.getAllByTestId('feedback')).toHaveLength(1);
  expect(view.getByTestId('feedback').props.children).toBe('community-forum');
  await press('community-half-news');
  expect(calls.filter((c) => c.includes('/api/news'))).toHaveLength(1);
});

it('lets a guest read, and shows the sign-in instead of the fields', async () => {
  const asked = jest.fn();
  const off = subscribeSignInRequests(asked);
  const { view, press } = await show();
  await press('community-half-forum');
  expect(view.queryByTestId('forum-new-topic')).toBeNull();
  await press('forum-signin');
  expect(asked).toHaveBeenCalled();
  await press('forum-topic-1');
  expect(view.getByText('Hello all')).toBeTruthy();
  expect(view.getByTestId('forum-official')).toBeTruthy();
  expect(view.getByTestId('forum-guest')).toBeTruthy();
  expect(view.queryByTestId('forum-body-input')).toBeNull();
  expect(view.queryByTestId('forum-report-topic-1')).toBeNull();
  expect(calls).not.toContain('GET /api/forum/me');
  off();
});

it('goes the whole way: nickname, topic, reply, report, delete, limit', async () => {
  signedIn();
  const { view, press, type, value } = await show();
  await press('community-half-forum');
  await press('forum-new-topic');

  await type('forum-nick-input', 'Taken');
  await press('forum-nick-save');
  expect(view.getByText('This nickname is taken.')).toBeTruthy();
  await type('forum-nick-input', 'Ana');
  await press('forum-nick-save');
  expect(view.getByText(/This is your account name/)).toBeTruthy();
  await type('forum-nick-input', 'Anita');
  await press('forum-nick-save');

  await type('forum-title-input', 'My question');
  await type('forum-body-input', 'How do I say it?');
  // two taps before the answer: one topic
  await act(async () => {
    fireEvent.press(view.getByTestId('forum-send'));
    fireEvent.press(view.getByTestId('forum-send'));
  });
  await flush();
  expect(calls.filter((c) => c === 'POST /api/forum/topic')).toHaveLength(1);
  expect(view.getByTestId('forum-topic-item-10')).toBeTruthy();
  expect(view.getByText('How do I say it?')).toBeTruthy();

  await press('forum-back');
  await press('forum-topic-1');
  await type('forum-body-input', 'Nice to meet you');
  // the draft survives the News half
  await press('community-half-news');
  await press('community-half-forum');
  expect(value('forum-body-input')).toBe('Nice to meet you');
  await press('forum-send');
  expect(view.getByText('Nice to meet you')).toBeTruthy();
  expect(value('forum-body-input')).toBe('');

  await press('forum-report-topic-1');
  await press('forum-confirm-yes');
  expect(calls).toContain('POST /api/forum/report');
  expect(view.getByTestId('forum-reported-topic-1')).toBeTruthy();

  await press('forum-delete-post-11');
  await press('forum-confirm-no');
  expect(view.getByTestId('forum-post-item-11')).toBeTruthy();
  await press('forum-delete-post-11');
  await press('forum-confirm-yes');
  expect(calls).toContain('DELETE /api/forum/item?kind=post&id=11');
  expect(view.queryByTestId('forum-post-item-11')).toBeNull();

  server.fail = { status: 429, error: 'locked', retryAfterSec: 7200 };
  await type('forum-body-input', 'One too many');
  await press('forum-send');
  expect(view.getByText('You have reached the daily limit. You can try again in 2 h.')).toBeTruthy();
  expect(value('forum-body-input')).toBe('One too many');
});

it('deletes an own topic and returns to the list; a refusal is said in the box', async () => {
  signedIn();
  server.nick = 'Anita';
  server.topics = [topic(5, 'Mine', msg(5, 'Anita', 'x', true))];
  const { view, press } = await show();
  await press('community-half-forum');
  await press('forum-topic-5');
  server.fail = { status: 409, error: 'has_replies' };
  await press('forum-delete-topic-5');
  await press('forum-confirm-yes');
  expect(view.getByText(/Others have already replied/)).toBeTruthy();
  await press('forum-confirm-yes');
  expect(view.queryByTestId('forum-confirm')).toBeNull();
  expect(view.getByTestId('forum-empty')).toBeTruthy();
});

it('says that the sign-in expired, keeps the draft and restarts at the sign-in', async () => {
  signedIn();
  server.nick = 'Anita';
  const { view, press, type, value } = await show();
  await press('community-half-forum');
  await press('forum-topic-1');
  await type('forum-body-input', 'Still here');
  server.fail = { status: 401, error: 'bad_token' };
  await press('forum-send');
  expect(view.getByText('Your sign-in has expired. Sign in again.')).toBeTruthy();
  expect(value('forum-body-input')).toBe('Still here');
  await press('forum-signin');
  expect(loadSession()).toBeNull();
  expect(reload).toHaveBeenCalled();
});

it('tells a banned account that it cannot write', async () => {
  signedIn();
  server.nick = 'Anita';
  server.banned = true;
  const { view, press } = await show();
  await press('community-half-forum');
  expect(view.getByTestId('forum-banned')).toBeTruthy();
  expect(view.queryByTestId('forum-new-topic')).toBeNull();
  await press('forum-topic-1');
  expect(view.getByTestId('forum-banned')).toBeTruthy();
  expect(view.queryByTestId('forum-body-input')).toBeNull();
});

it('offline: an error with a retry, and a failed send keeps the text', async () => {
  signedIn();
  server.nick = 'Anita';
  server.offline = true;
  const { view, press, type, value } = await show();
  await press('community-half-forum');
  expect(view.getByTestId('forum-load-error')).toBeTruthy();
  server.offline = false;
  await press('forum-retry');
  expect(view.queryByTestId('forum-load-error')).toBeNull();
  await press('forum-new-topic');
  // the nickname was not read while offline
  if (view.queryByTestId('forum-retry')) await press('forum-retry');
  await type('forum-title-input', 'Offline title');
  await type('forum-body-input', 'Offline text');
  server.offline = true;
  await press('forum-send');
  expect(view.getByText('No connection. Your text is still here.')).toBeTruthy();
  expect(value('forum-title-input')).toBe('Offline title');
  expect(value('forum-body-input')).toBe('Offline text');
});

it('pages the topics and the replies with "more", and a sent reply reaches the last page', async () => {
  signedIn();
  server.nick = 'Anita';
  const posts = [21, 22, 23, 24, 25].map((id) => msg(id, 'Bela', `reply ${id}`));
  server.topics = [topic(1, 'A', msg(1, 'Bela', 'a'), posts), topic(2, 'B', msg(2, 'Bela', 'b')), topic(3, 'C', msg(3, 'Bela', 'c'))];
  const { view, press, type } = await show();
  await press('community-half-forum');
  expect(view.queryByTestId('forum-topic-3')).toBeNull();
  await press('forum-more');
  expect(view.getByTestId('forum-topic-3')).toBeTruthy();
  expect(view.queryByTestId('forum-more')).toBeNull();

  await press('forum-topic-1');
  expect(view.queryByText('reply 23')).toBeNull();
  await press('forum-more');
  expect(view.getByText('reply 23')).toBeTruthy();
  await type('forum-body-input', 'the newest');
  await press('forum-send');
  expect(view.getByText('reply 25')).toBeTruthy();
  expect(view.getByText('the newest')).toBeTruthy();
  expect(view.queryByTestId('forum-more')).toBeNull();
});

/** A promise and the call that resolves it and lets the screen take the answer. */
function held() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  const release = async () => {
    await act(async () => resolve());
    await flush();
  };
  return { promise, release };
}

it('a late reply of one topic does not touch the topic opened meanwhile', async () => {
  signedIn();
  server.nick = 'Anita';
  server.topics.push(topic(2, 'Second', msg(3, 'Bela', 'other body')));
  const { view, press, type } = await show();
  await press('community-half-forum');
  await press('forum-topic-1');
  await type('forum-body-input', 'for the first');
  const answer = held();
  hold = answer.promise;
  await press('forum-send');
  await press('forum-back');
  await press('forum-topic-2');
  await answer.release();
  expect(view.getByText('other body')).toBeTruthy();
  expect(view.queryByText('for the first')).toBeNull();
});

it('a late new topic does not pull back whoever left "New topic", and the list shows it', async () => {
  signedIn();
  server.nick = 'Anita';
  const { view, press, type } = await show();
  await press('community-half-forum');
  await press('forum-new-topic');
  await type('forum-title-input', 'Late one');
  await type('forum-body-input', 'body');
  const answer = held();
  hold = answer.promise;
  await press('forum-send');
  await press('forum-back');
  await answer.release();
  expect(view.getByTestId('forum-new-topic')).toBeTruthy();
  expect(view.getByTestId('forum-topic-10')).toBeTruthy();
});

it('posts once when the field is left and reopened while sending', async () => {
  signedIn();
  server.nick = 'Anita';
  const { view, press, type, value } = await show();
  await press('community-half-forum');
  await press('forum-topic-1');
  await type('forum-body-input', 'only once');
  const answer = held();
  hold = answer.promise;
  await press('forum-send');
  await press('forum-back');
  await press('forum-topic-1');
  expect(view.getByText('…')).toBeTruthy();
  await press('forum-send');
  await answer.release();
  expect(calls.filter((c) => c === 'POST /api/forum/post')).toHaveLength(1);
  expect(value('forum-body-input')).toBe('');
  expect(view.getByText('only once')).toBeTruthy();
});

it('keeps a text that was changed while the old one was being sent', async () => {
  signedIn();
  server.nick = 'Anita';
  const { press, type, value } = await show();
  await press('community-half-forum');
  await press('forum-topic-1');
  await type('forum-body-input', 'first');
  const answer = held();
  hold = answer.promise;
  await press('forum-send');
  await type('forum-body-input', 'first, and more');
  await answer.release();
  expect(value('forum-body-input')).toBe('first, and more');
});

it('signs in again after the session was removed in another tab', async () => {
  signedIn();
  server.nick = 'Anita';
  const { press } = await show();
  await press('community-half-forum');
  (global as any).localStorage.removeItem(SESSION_KEY); // another tab: nothing here is told
  await press('community-half-news');
  await press('community-half-forum');
  await press('forum-signin');
  expect(reload).toHaveBeenCalled();
});

it('keeps the news unread while the Forum half is open, and counts it back on News', async () => {
  news = [{ id: 7, createdAt: 1, texts: { en: { title: 'New version', body: 'B' } } }];
  const answer = held();
  holdNews = answer.promise;
  const { view, press } = await show();
  await press('community-half-forum');
  await answer.release();
  expect(hasUnseenNews()).toBe(true);
  await press('community-half-news');
  expect(view.getByText('New version')).toBeTruthy();
  expect(hasUnseenNews()).toBe(false);
});
