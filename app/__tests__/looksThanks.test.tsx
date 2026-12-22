// The lasting place of the thanks and the vote link (end of the theme picker), and the first start marking the
// "Four new looks" sheet as seen.

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.0.0' } },
}));

const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (key: string) => mockFlags.has(key),
  setFlag: (key: string) => void mockFlags.add(key),
}));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: mockReplace, push: jest.fn(), navigate: jest.fn() }),
  router: { replace: (...args: unknown[]) => mockReplace(...args), back: jest.fn(), push: jest.fn() },
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { isLooksSheetDue } from '@/lib/looksSheet';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import OnboardingScreen from '../onboarding';
import PlacementScreen from '../placement';
import ThemesScreen from '../themes';

jest.setTimeout(30000);

const flush = makeFlush(8);
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

beforeEach(() => {
  mockFlags.clear();
  openURL.mockClear();
});

// First, while the database still has no saved direction.
it('the placement test from the first start marks the sheet as seen', async () => {
  const view = render(<PlacementScreen />);
  await flush();
  fireEvent.press(view.getByTestId('placement-beginner'));
  await flush();
  expect(isLooksSheetDue()).toBe(false);
});

it('the end of the first start marks the sheet as seen', async () => {
  const view = render(<OnboardingScreen />);
  for (const label of ['English', 'Magyar', 'Get started', "Let's start", 'Continue']) fireEvent.press(view.getByText(label));
  await act(async () => { fireEvent.press(view.getByText('A1')); });
  await flush();
  expect(isLooksSheetDue()).toBe(false);
});

it.each([
  ['night', 'hu', 'Szavazz a kinézetekről', '?lang=hu'],
  ['brutal', 'de', 'Stimme über die Looks ab', ''],
  ['classic', 'es', 'Vota los aspectos', '?lang=es'],
])('theme picker under %s (%s): the thanks and the vote link at the end', async (skin, lang, label, query) => {
  setLanguage(lang);
  await getDb().setSkin(skin as never);
  const view = render(<ThemeProvider><ThemesScreen /></ThemeProvider>);
  await flush();
  expect(view.getByTestId('themes-thanks')).toBeTruthy();
  expect(view.getByText(label)).toBeTruthy();
  fireEvent.press(view.getByTestId('themes-vote'));
  expect(openURL).toHaveBeenCalledWith(`https://kimacha-looks.kichata.workers.dev/${query}`);
});
