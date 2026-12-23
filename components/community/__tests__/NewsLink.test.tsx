// An https address inside a news text is a link; nothing else is.

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});
jest.mock('@/lib/screenFeedback', () => () => null);

import { fireEvent, render } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import NewsList from '@/components/community/NewsList';
import { resetNewsForTests } from '@/lib/cloud/news';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
const realOS = Platform.OS;
const realFetch = global.fetch;
const realLocation = (window as any).location;

const BODY = 'Vote: https://kimacha-looks.kichata.workers.dev/?lang=en.\nOld http://example.com and javascript:alert(1) stay text (https://example.com/a)';

beforeEach(() => {
  resetNewsForTests();
  Platform.OS = 'web';
  (window as any).location = { search: '' };
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ items: [{ id: 1, createdAt: Date.UTC(2026, 11, 22, 12), texts: { en: { title: 'News', body: BODY } } }] }),
  }) as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (window as any).location = realLocation;
});

it('only the https addresses are links, without the closing punctuation, and the text stays whole and selectable', async () => {
  const view = render(<ThemeProvider><NewsList /></ThemeProvider>);
  await flush();
  const links = view.getAllByRole('link');
  expect(links.map((l) => l.props.children)).toEqual(['https://kimacha-looks.kichata.workers.dev/?lang=en', 'https://example.com/a']);
  for (const link of links) fireEvent.press(link);
  expect(openURL.mock.calls).toEqual([['https://kimacha-looks.kichata.workers.dev/?lang=en'], ['https://example.com/a']]);
  const body = view.getByTestId('news-body-1');
  expect(body.props.selectable).toBe(true);
  const flat = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flat).join('') : flat(node?.props?.children ?? ''));
  expect(flat(body)).toBe(BODY);
});
