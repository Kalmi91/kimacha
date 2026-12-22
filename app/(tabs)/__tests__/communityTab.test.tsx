// The Community tab: web only, guests too, with a red dot while there is unread news.

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const mockScreens: Record<string, any> = {};
jest.mock('expo-router', () => {
  const React = require('react');
  // Tabs mock: draws the Community tab's own button, keeps every screen's options.
  const Tabs = ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      React.Fragment,
      null,
      React.Children.map(children, (c: React.ReactElement<any>) => {
        mockScreens[c.props.name] = c.props.options;
        const { tabBarButton } = c.props.options;
        return c.props.name === 'community' && tabBarButton ? tabBarButton({}) : null;
      })
    );
  Tabs.Screen = function Screen() {
    return null;
  };
  return { Tabs, router: { replace: jest.fn(), push: jest.fn() } };
});

import { act, render } from '@testing-library/react-native';
import { Platform } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import { markNewsSeen, resetNewsForTests } from '@/lib/cloud/news';
import { clearSession } from '@/lib/cloud/session';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);
const realOS = Platform.OS;
const realFetch = global.fetch;
const realLocation = (window as any).location;
let fetchMock: jest.Mock;

beforeEach(() => {
  resetNewsForTests();
  clearSession(); // a guest
  Platform.OS = 'web';
  (window as any).location = { search: '' }; // read by lib/webTestParams.ts on web
  fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ items: [{ id: 1, createdAt: 1, texts: { en: { title: 'T', body: 'B' } } }] }) }));
  global.fetch = fetchMock as any;
});

afterAll(() => {
  Platform.OS = realOS;
  global.fetch = realFetch;
  (window as any).location = realLocation;
});

const show = async () => {
  const view = render(<ThemeProvider><TabLayout /></ThemeProvider>);
  await flush();
  return view;
};

it('is shown to a guest on web, with a dot until the news was seen', async () => {
  const view = await show();
  expect(mockScreens.community.href).toBeUndefined();
  expect(fetchMock).toHaveBeenCalledWith('/api/news');
  expect(view.getByTestId('tab-dot-community')).toBeTruthy();
  expect(mockScreens.community.tabBarAccessibilityLabel).toBe('Community, unread news');
  await act(async () => markNewsSeen());
  expect(view.queryByTestId('tab-dot-community')).toBeNull();
  expect(mockScreens.community.tabBarAccessibilityLabel).toBe('Community');
});

it('has no dot when the request fails', async () => {
  fetchMock.mockRejectedValue(new Error('offline'));
  const view = await show();
  expect(view.queryByTestId('tab-dot-community')).toBeNull();
});

it('is hidden on native, and no request goes out', async () => {
  Platform.OS = 'android';
  const view = await show();
  expect(mockScreens.community.href).toBeNull();
  expect(mockScreens.community.tabBarButton).toBeUndefined();
  expect(view.queryByTestId('tab-dot-community')).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
