// The level choice of the Hungarian deck has two A1 buttons (lib/pcicBands.ts): the Learn tab starts on the easy A1, picking A1+ shows
// it on the level chip, brings the A1+ words first, and stays after a restart.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({ ...require('@/test-utils/mocks').focusEffectRouterMock(), useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

import { fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { loadBand, saveBand } from '@/lib/pcicBands';
import { ThemeProvider } from '@/lib/ThemeContext';
import { loadLearnResume } from '@/lib/learnResume';
import easyIds from '@/data/words/hu/a1-easy.json';
import { makeFlush } from '@/test-utils/flush';
import LevelChoice from '@/components/settings/LevelChoice';
import PcicScreen from '../index';

const flush = makeFlush(8);
const EASY = new Set(easyIds.map((id) => `h${id}`));
const queued = async () => (await loadLearnResume(getDb(), 'A1'))?.order ?? [];

it('A1 by default, A1+ once it is picked, and the pick is kept', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'hu');
  await db.resetPcicCards();
  await db.setPcicLevel('A1');
  await db.setIntroCard(false);

  const screen = render(<PcicScreen />);
  await flush();
  expect(screen.getByText('A1 ▾')).toBeTruthy();
  const before = await queued();
  expect(before.length).toBeGreaterThan(0);
  expect(before.every((id) => EASY.has(id))).toBe(true);

  // the A1+ button of Settings
  screen.unmount();
  const settings = render(<LevelChoice Row={({ children }) => <>{children}</>} />);
  await flush();
  expect(settings.getByTestId('settings-level-A1').props.accessibilityState).toEqual({ checked: true });
  fireEvent.press(settings.getByTestId('settings-level-A1+'));
  await flush();
  expect(settings.getByTestId('settings-level-A1+').props.accessibilityState).toEqual({ checked: true });
  settings.unmount();
  const back = render(<PcicScreen />);
  await flush();
  expect(back.getByText('A1+ ▾')).toBeTruthy();
  expect(await db.getPcicLevel()).toBe('A1');
  expect(await loadBand(db, 'A1')).toBe('plus');
  const after = await queued();
  expect(after.length).toBeGreaterThan(0);
  expect(after.some((id) => EASY.has(id))).toBe(false);

  back.unmount();
  const again = render(<PcicScreen />);
  await flush();
  expect(again.getByText('A1+ ▾')).toBeTruthy();
});

it('the header of a new look shows A1+ too', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'hu');
  await db.resetPcicCards();
  await db.setPcicLevel('A1');
  await db.setIntroCard(false);
  await saveBand(db, 'A1', 'plus');
  await db.setSkin('vonal');

  const screen = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
  await flush();
  expect(screen.getByTestId('learn-look-header')).toBeTruthy();
  expect(screen.getByTestId('learn-level-chip')).toHaveTextContent(/A1\+/);
});
