jest.mock('../appLog', () => ({ appLog: {
  unsent: () => mockUnsent(),
  markSent: (id: number) => mockMarkSent(id),
} }));
jest.mock('../buildFlavor', () => ({ get IS_PLAY_BUILD() { return mockPlay; } }));

import { Platform } from 'react-native';
import type { AppLogEntry, UnsentEntry } from '../appLogFormat';

let mockPlay = false;
const mockUnsent = jest.fn<UnsentEntry[], []>();
const mockMarkSent = jest.fn();
const fetchMock = jest.fn();
const realFetch = global.fetch;
let now = 0;
const RETRY_MS = 60_000;

const entry = (over: Partial<AppLogEntry> = {}): AppLogEntry => ({
  timestamp: 1, version: 'v4.2.36 (161)', event: 'js-error', message: 'Broken thing', stack: 'at Screen', ...over,
});
const queue = (...entries: AppLogEntry[]) => mockUnsent.mockReturnValueOnce(entries.map((e, i) => ({ id: i + 1, entry: e }))).mockReturnValue([]);
const marked = () => mockMarkSent.mock.calls.map(([id]) => id);
const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

function load(os: 'web' | 'android' = 'web'): () => Promise<void> {
  let send!: () => Promise<void>;
  // outside isolateModules: the module reads Platform when it posts, from the main registry
  jest.replaceProperty(Platform, 'OS', os);
  jest.isolateModules(() => {
    send = require('../crashReport').sendCrashReports;
  });
  return send;
}

beforeEach(() => {
  mockPlay = false;
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  mockUnsent.mockReset().mockReturnValue([]);
  mockMarkSent.mockReset();
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
  global.fetch = fetchMock as unknown as typeof fetch;
  jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', false);
});

afterEach(() => {
  jest.restoreAllMocks();
  global.fetch = realFetch;
});

it.each([
  ['web', '/api/crash'],
  ['android', 'https://kimacha.kichata.workers.dev/api/crash'],
] as const)('posts from %s to %s with the five report fields only', async (os, url) => {
  queue(entry());
  await load(os)();
  expect(fetchMock.mock.calls[0][0]).toBe(url);
  expect(bodies()).toEqual([{ event: 'js-error', version: 'v4.2.36 (161)', platform: os, message: 'Broken thing', stack: 'at Screen' }]);
  expect(marked()).toEqual([1]);
});

it.each(['the Play build', 'a development build'])('sends and marks nothing in %s', async (which) => {
  if (which === 'the Play build') mockPlay = true;
  else jest.replaceProperty(globalThis as typeof globalThis & { __DEV__: boolean }, '__DEV__', true);
  queue(entry());
  await load()();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(mockMarkSent).not.toHaveBeenCalled();
});

it.each<[string, () => void]>([
  ['the network fails', () => fetchMock.mockRejectedValueOnce(new Error('offline'))],
  ['the server answers 500', () => fetchMock.mockResolvedValueOnce({ ok: false, status: 500 })],
  ['the server answers 429', () => fetchMock.mockResolvedValueOnce({ ok: false, status: 429 })],
])('keeps the entry for later when %s', async (_name, fail) => {
  const send = load();
  fail();
  queue(entry());
  await expect(send()).resolves.toBeUndefined();
  expect(mockMarkSent).not.toHaveBeenCalled();
  now += RETRY_MS;
  queue(entry());
  await send();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(marked()).toEqual([1]);
});

it.each([400, 413])('gives up on an entry the server refuses with %i', async (status) => {
  fetchMock.mockResolvedValueOnce({ ok: false, status });
  queue(entry());
  await load()();
  expect(marked()).toEqual([1]);
});

it.each([
  'ResizeObserver loop limit exceeded', 'Script error.', 'Script error', 'TypeError: Failed to fetch', 'NetworkError when attempting',
  'Load failed', 'Network request failed', 'AbortError', 'The operation was aborted', 'play() request was interrupted',
  'needs a user gesture', "the user didn't interact with the document",
])('marks but does not post the noise "%s", and posts it when the screen went down', async (message) => {
  queue(entry({ message }), entry({ message, event: 'unhandled-rejection' }), entry({ message, event: 'render-error' }));
  await load()();
  expect(bodies().map((b) => b.event)).toEqual(['render-error']);
  expect(marked()).toEqual([1, 2, 3]);
});

it('does not post an error of a browser extension', async () => {
  queue(entry({ stack: 'at x (chrome-extension://abc/content.js:1:1)' }));
  await load()();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(marked()).toEqual([1]);
});

it('posts a process exit only for the reasons that are the fault of the app', async () => {
  const exit = (reason: number) => entry({ event: 'process-exit', message: `reason=${reason} (x); pssKb=1`, stack: '' });
  queue(...[3, 4, 5, 6, 7, 10].map(exit));
  await load('android')();
  expect(bodies().map((b) => b.message.split(' ')[0])).toEqual(['reason=4', 'reason=5', 'reason=6', 'reason=7']);
  expect(marked()).toEqual([1, 2, 3, 4, 5, 6]);
});

it('posts the same error once and marks both entries', async () => {
  queue(entry(), entry({ timestamp: 2 }));
  await load()();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(marked()).toEqual([1, 2]);
});

it('posts at most ten errors per start', async () => {
  const send = load();
  queue(...Array.from({ length: 12 }, (_, i) => entry({ message: `Failure ${i}` })));
  await send();
  queue(entry({ message: 'One more' }));
  await send();
  expect(fetchMock).toHaveBeenCalledTimes(10);
});

it('does not lose a call made during a running send, and does not run them in parallel', async () => {
  const send = load();
  let release!: (value: unknown) => void;
  fetchMock.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
  mockUnsent
    .mockReturnValueOnce([{ id: 1, entry: entry() }])
    .mockReturnValueOnce([{ id: 2, entry: entry({ message: 'Second' }) }]);
  const first = send();
  await send();
  expect(mockUnsent).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  release({ ok: true, status: 200 });
  await first;
  expect(bodies().map((b) => b.message)).toEqual(['Broken thing', 'Second']);
  expect(marked()).toEqual([1, 2]);
});

it('never throws when the log cannot be read, and works on the next call', async () => {
  const send = load();
  mockUnsent.mockImplementationOnce(() => { throw new Error('busy'); });
  await expect(send()).resolves.toBeUndefined();
  now += RETRY_MS;
  queue(entry());
  await send();
  expect(marked()).toEqual([1]);
});

it('gives one request for fifty calls while the server is down, and one more after a minute', async () => {
  const send = load();
  fetchMock.mockResolvedValue({ ok: false, status: 500 });
  mockUnsent.mockReturnValue([{ id: 1, entry: entry() }]);
  // the first is still running while the next ones come
  await Promise.all(Array.from({ length: 25 }, () => send()));
  for (let i = 0; i < 25; i++) await send();
  now += RETRY_MS - 1;
  await send();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  now += 1;
  await send();
  await send();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(mockMarkSent).not.toHaveBeenCalled();
});

it('keeps a limit of its own for the errors that took the app down', async () => {
  const send = load();
  queue(...Array.from({ length: 12 }, (_, i) => entry({ message: `Failure ${i}` })), entry({ event: 'render-error' }));
  await send();
  expect(bodies().map((b) => b.event)).toEqual([...Array(10).fill('js-error'), 'render-error']);
  queue(...Array.from({ length: 12 }, (_, i) => entry({ event: 'js-fatal', message: `Fatal ${i}` })));
  await send();
  expect(fetchMock).toHaveBeenCalledTimes(20);
});

const fatal = entry({ event: 'js-fatal', timestamp: 100_000 });
const exit = (reason: number, timestamp: number) => entry({ event: 'process-exit', timestamp, message: `reason=${reason} (x); pssKb=1`, stack: '' });

it.each<[string, AppLogEntry[], string[]]>([
  ['a js-fatal and the exit it caused', [fatal, exit(4, 101_000)], ['js-fatal']],
  ['a crash exit alone', [exit(4, 101_000)], ['process-exit']],
  ['a crash exit an hour after a js-fatal', [fatal, exit(4, 100_000 + 3_600_000)], ['js-fatal', 'process-exit']],
  ['a native crash next to a js-fatal', [fatal, exit(5, 101_000)], ['js-fatal', 'process-exit']],
  ['an ANR next to a js-fatal', [fatal, exit(6, 101_000)], ['js-fatal', 'process-exit']],
])('posts %s as expected and marks all', async (_name, entries, events) => {
  queue(...entries);
  await load('android')();
  expect(bodies().map((b) => b.event)).toEqual(events);
  expect(marked()).toEqual(entries.map((_, i) => i + 1));
});

it('posts one report for a js-fatal and its exit when the exit enters the log only after the fatal went out', async () => {
  const send = load('android');
  queue(fatal);
  await send();
  queue(exit(4, 101_000));
  await send();
  expect(bodies().map((b) => b.event)).toEqual(['js-fatal']);
  expect(mockMarkSent).toHaveBeenCalledTimes(2);
});
