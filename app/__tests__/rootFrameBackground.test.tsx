// Emulator, 2026-12-22: in Night every stack screen had a white strip under the navigation pill. The root frame pads
// the screens above the system bar (lib/bottomGutter.ts), and in that gap the white window showed through.

let mockSelection: Record<string, unknown> = {};
// The navigator theme the root hands down: its background shows where a screen does not paint.
let mockNavTheme: unknown;
const mockDark = { dark: true, colors: { background: 'dark-default' } };
const mockLight = { dark: false, colors: { background: 'light-default' } };

jest.mock('react-native-reanimated', () => ({}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-router', () => {
  const Stack = () => null;
  Stack.Screen = function Screen() {
    return null;
  };
  return {
    Stack,
    ThemeProvider: ({ children, value }: { children: React.ReactNode; value: unknown }) => {
      mockNavTheme = value;
      return children;
    },
    get DarkTheme() {
      return mockDark;
    },
    get DefaultTheme() {
      return mockLight;
    },
    router: { replace: jest.fn() },
    useSegments: () => ['themes'],
    usePathname: () => '/themes',
    ErrorBoundary: () => null,
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 48 }) }));
jest.mock('@/lib/ThemeContext', () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useTheme: () => mockSelection,
}));
jest.mock('@/lib/database', () => ({ getDb: () => ({}) }));
jest.mock('@/lib/learner', () => ({
  LearnerStore: class {
    refresh = async () => ({ onboarded: false });
    subscribe = () => () => {};
  },
  LearnerProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/lib/i18n', () => ({ initI18n: jest.fn(), setLanguage: jest.fn(), subscribeLanguage: () => () => {}, t: () => ({}) }));
jest.mock('@/lib/appDiagnostics', () => ({ collectProcessExits: async () => {}, installErrorLogging: jest.fn(), logError: jest.fn() }));
jest.mock('@/lib/cloud/boardSync', () => ({ startBoardSync: () => () => {} }));
jest.mock('@/lib/useAppResume', () => ({ useAppResume: () => ({ settled: true, arrived: true }) }));
jest.mock('@/lib/usageTimer', () => ({ startUsageTimer: jest.fn(), stopUsageTimer: jest.fn(), noteInteraction: jest.fn() }));
jest.mock('@/lib/speech', () => ({ noteSpeechTouch: jest.fn(), watchAppStateForSpeech: () => () => {} }));
jest.mock('@/components/cloud/CloudGate', () => () => null);
jest.mock('@/components/UsageToast', () => () => null);
jest.mock('@/components/StatusBarStrip', () => () => null);
jest.mock('@/components/SpeechFeedback', () => () => null);
jest.mock('@/components/HuAccentIntro', () => () => null);
jest.mock('@/components/ThanksPopup', () => () => null);
jest.mock('@/components/learn/LearnTip', () => () => null);
jest.mock('@/lib/screenFeedback', () => ({ ScreenFeedbackFrame: () => null }));
jest.mock('@/components/WideColumn', () => ({ ColumnFrame: () => null }));
jest.mock('@/components/AppErrorBoundary', () => ({ children }: { children: React.ReactNode }) => children);

import { render, screen } from '@testing-library/react-native';
import { act } from 'react';
import { StyleSheet } from 'react-native';

import AppRoot from '@/app/_layout';
import { grammarColorsFor } from '@/lib/grammarColors';

async function frame(theme: string, skin: string, skinMix?: unknown) {
  mockSelection = { theme, skin, skinMix };
  await render(<AppRoot />);
  await act(async () => {});
  return StyleSheet.flatten(screen.getByTestId('root-frame').props.style);
}

it.each([
  ['night-dark', 'night'],
  ['vonal-light', 'vonal'],
  ['edes-light', 'edes'],
  ['radio-light', 'radio'],
  ['radio-dark', 'radio'],
  ['verseny-light', 'verseny'],
  ['verseny-dark', 'verseny'],
  ['nepi-dark', 'nepi'],
])('%s: the gap under the screen has the look\'s own background', async (theme, skin) => {
  const style = await frame(theme, skin);
  expect(style.paddingBottom).toBe(48);
  expect(style.backgroundColor).toBe(grammarColorsFor(theme as never).bg);
});

it.each([
  ['brand-light', 'brutal', undefined],
  ['night-dark', 'mix', { colors: 'night', font: 'night', shape: 'night', decor: 'none' }],
])('%s, %s: an old look and a mix stay without a background', async (theme, skin, mix) => {
  const style = await frame(theme, skin, mix);
  expect(style.paddingBottom).toBe(48);
  expect(style.backgroundColor).toBeUndefined();
});

it.each([
  ['night-dark', 'night', true],
  ['vonal-light', 'vonal', false],
  ['edes-light', 'edes', false],
  ['radio-light', 'radio', false],
  ['radio-dark', 'radio', true],
  ['verseny-light', 'verseny', false],
  ['verseny-dark', 'verseny', true],
  ['nepi-dark', 'nepi', true],
])('%s: the navigator has the look\'s own background', async (theme, skin, dark) => {
  await frame(theme, skin);
  expect(mockNavTheme).toEqual({ dark, colors: { background: grammarColorsFor(theme as never).bg } });
});

it.each([
  ['brand-light', 'brutal', undefined, mockLight],
  ['brand-dark', 'brutal', undefined, mockDark],
  ['night-dark', 'mix', { colors: 'night', font: 'night', shape: 'night', decor: 'none' }, mockDark],
])('%s, %s: an old look and a mix keep the navigator\'s own theme', async (theme, skin, mix, expected) => {
  await frame(theme, skin, mix);
  expect(mockNavTheme).toBe(expected);
});
