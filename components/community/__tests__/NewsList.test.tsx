// The Community screen: loading, error + retry, empty, list.

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('@/lib/screenFeedback', () => () => null);

import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import NewsList from '@/components/community/NewsList';
import { hasUnseenNews, resetNewsForTests } from '@/lib/cloud/news';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const realOS = Platform.OS;
const realFetch = global.fetch;
const realLocation = (window as any).location;
let fetchMock: jest.Mock;
const answer = (items: unknown) => ({ ok: true, json: async () => ({ items }) });

beforeEach(() => {
  resetNewsForTests();
  Platform.OS = 'web';
  (window as any).location = { search: '' }; // read by lib/webTestParams.ts on web
  fetchMock = jest.fn();
  global.fetch = fetchMock as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (window as any).location = realLocation;
});

const show = () => render(<ThemeProvider><NewsList /></ThemeProvider>);

it('says it is loading while the answer is out', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}));
  const view = show();
  await flush();
  expect(view.getByTestId('news-loading')).toBeTruthy();
});

it('shows the error with a retry that loads the list', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(answer([]));
  const view = show();
  await flush();
  expect(view.getByTestId('news-error')).toBeTruthy();
  await act(async () => {
    fireEvent.press(view.getByTestId('news-retry'));
  });
  await flush();
  expect(view.queryByTestId('news-error')).toBeNull();
  expect(view.getByTestId('news-empty')).toBeTruthy();
});

it('lists the news with its line breaks and marks it seen', async () => {
  const body = 'Line one\nLine two';
  fetchMock.mockResolvedValue(answer([{ id: 7, createdAt: Date.UTC(2026, 11, 21, 12), texts: { en: { title: 'New version', body } } }]));
  const view = show();
  await flush();
  expect(view.getByText('New version')).toBeTruthy();
  expect(view.getByText(body).props.selectable).toBe(true);
  expect(view.getByText(/2026/)).toBeTruthy();
  expect(hasUnseenNews()).toBe(false);
});
