// The one-time "Four new looks" sheet (4.3.0): once for someone who used the app before, never for a new user.

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.0.0' } },
}));

const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (key: string) => mockFlags.has(key),
  setFlag: (key: string) => void mockFlags.add(key),
}));

const mockPush = jest.fn();
let mockSegments: string[] = ['(tabs)'];
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useSegments: () => mockSegments,
}));

import { fireEvent, render } from '@testing-library/react-native';
import { Linking, Modal, StyleSheet } from 'react-native';

import LooksSheet from '@/components/LooksSheet';
import { LOOK_ART } from '@/constants/lookArt';
import { SKINS } from '@/constants/Skins';
import { grammarColorsFor } from '@/lib/grammarColors';
import { themeKeyFor } from '@/lib/skinTheme';
import { setLanguage, t } from '@/lib/i18n';
import { LOOKS_SHEET_KEY } from '@/lib/looksSheet';
import { ThemeProvider } from '@/lib/ThemeContext';

const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

const show = (props: Partial<{ returning: boolean; waiting: boolean }> = {}) =>
  render(
    <ThemeProvider>
      <LooksSheet returning waiting={false} {...props} />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockFlags.clear();
  mockPush.mockClear();
  openURL.mockClear();
  mockSegments = ['(tabs)'];
  setLanguage('en');
});

it('an old user on a tab screen sees it, with the looks named as in the app and all four pictures', () => {
  const view = show();
  expect(view.getByTestId('looks-sheet')).toBeTruthy();
  expect(view.getByText('Four new looks')).toBeTruthy();
  expect(view.getByText('Night, One line, Sweet and Kitchen radio are here. Your look did not change, you can switch in Settings.')).toBeTruthy();
  expect(view.getByText('Thank you to everyone who told us in the vote which looks they like.')).toBeTruthy();
  for (const look of ['night', 'line', 'sweet', 'radio'] as const) {
    expect(view.getByTestId(`looks-sheet-art-${look}`).props.source).toBe(LOOK_ART[look].source);
  }
});

it('each picture stands on the ground of its own look', () => {
  const view = show();
  for (const [look, skin] of [['night', 'night'], ['line', 'vonal'], ['sweet', 'edes'], ['radio', 'radio']] as const) {
    const style = StyleSheet.flatten(view.getByTestId(`looks-sheet-tile-${look}`).props.style);
    expect(style.backgroundColor).toBe(grammarColorsFor(themeKeyFor(skin, SKINS[skin].modes[0], 'brand')).bg);
  }
});

it.each(['en', 'hu', 'es', 'de'])('%s: the four names come from the app strings', (lang) => {
  setLanguage(lang);
  const n = t().skins.names;
  const body = show().getByTestId('looks-sheet-body').props.children as string;
  for (const name of [n.night, n.vonal, n.edes, n.radio]) expect(body).toContain(name);
});

it.each([
  ['a new user', { returning: false }, ['(tabs)']],
  ['while the start is still busy', { waiting: true }, ['(tabs)']],
  ['in the first start', {}, ['onboarding']],
  ['over a lesson', {}, ['grammar', '[topic]']],
])('%s: nothing, and the flag stays unset', (_name, props, segments) => {
  mockSegments = segments as string[];
  expect(show(props).queryByTestId('looks-sheet')).toBeNull();
  expect(mockFlags.has(LOOKS_SHEET_KEY)).toBe(false);
});

it.each([
  ['the Close button', (v: ReturnType<typeof show>) => fireEvent.press(v.getByTestId('looks-sheet-close'))],
  ['the backdrop', (v: ReturnType<typeof show>) => fireEvent.press(v.getByTestId('looks-sheet-backdrop'))],
  ['Back', (v: ReturnType<typeof show>) => fireEvent(v.UNSAFE_getByType(Modal), 'requestClose')],
])('%s closes it for good, also after a restart', (_name, close) => {
  const view = show();
  close(view);
  expect(view.queryByTestId('looks-sheet')).toBeNull();
  expect(mockFlags.has(LOOKS_SHEET_KEY)).toBe(true);
  view.unmount();
  expect(show().queryByTestId('looks-sheet')).toBeNull();
});

it('"See the looks" opens the theme picker and marks it seen', () => {
  const view = show();
  fireEvent.press(view.getByTestId('looks-sheet-see'));
  expect(mockPush).toHaveBeenCalledWith('/themes');
  expect(view.queryByTestId('looks-sheet')).toBeNull();
  expect(mockFlags.has(LOOKS_SHEET_KEY)).toBe(true);
});

it.each([
  ['en', 'https://kimacha-looks.kichata.workers.dev/?lang=en'],
  ['es', 'https://kimacha-looks.kichata.workers.dev/?lang=es'],
  ['hu', 'https://kimacha-looks.kichata.workers.dev/?lang=hu'],
  ['de', 'https://kimacha-looks.kichata.workers.dev/'],
])('%s: "Tell your opinion too" opens %s and marks it seen', (lang, url) => {
  setLanguage(lang);
  const view = show();
  fireEvent.press(view.getByTestId('looks-sheet-vote'));
  expect(openURL).toHaveBeenCalledWith(url);
  expect(mockFlags.has(LOOKS_SHEET_KEY)).toBe(true);
});
