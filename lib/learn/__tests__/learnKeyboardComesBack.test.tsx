// Row 408: the keyboard did not always come up on the Words card. Two of the causes seen on the emulator (12-09):
// a one-time tip covered the card, the field was focused under it, and closing the tip brought no keyboard; and after
// a tab switch the field was still focused, so the focus of the card on return asked for nothing.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
type MockEntry = { cb: () => void | (() => void); cleanup?: void | (() => void) };
const mockScreen = new Set<MockEntry>();
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(() => {
      const entry: MockEntry = { cb, cleanup: cb() };
      mockScreen.add(entry);
      return () => {
        mockScreen.delete(entry);
        entry.cleanup?.();
      };
    }, [cb]);
  },
}));
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockItems = Array.from({ length: 6 }, (_, i) => ({
  id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, hu: `szo${i}`, kind: 'word', section: 'Test', order: i,
}));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'], PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find((item) => item.id === id),
  levelOfItem: (id: string) => (id.startsWith('a1-') ? 'A1' : undefined),
  setPcicTarget: () => {},
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Keyboard } from 'react-native';
import { getDb } from '@/lib/database';
import { closeLearnTip, useLearnTip } from '@/lib/learnTips';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { usePcicSession } from '../usePcicSession';

const day = localDateString();
const wait = (ms: number) => act(() => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));

// A field that behaves like the Android one: focus() on a field that is already focused asks for nothing
// (TextInputState), a real focus asks for the keyboard, blur() hides it.
let focused = false;
let keyboardUp = false;
let keyboardAsks = 0;
const field = {
  focus: jest.fn(() => {
    if (focused) return;
    focused = true;
    keyboardAsks++;
    keyboardUp = true;
  }),
  blur: jest.fn(() => {
    focused = false;
    keyboardUp = false;
  }),
  isFocused: () => focused,
};

const openWith = async (target: 'es' | 'hu') => {
  const db = getDb();
  await db.setOnboarding('en', target);
  await db.resetPcicCards();
  await db.setIntroCard(false);
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(5);
  await db.setPcicNewBonus(0, day);
  await db.setNoPileUp(true);
  await db.setMissCap(false);
  await db.setTiredButton(false);
  await db.setFatigueDetector(false);
  const hook = renderHook(() => usePcicSession());
  (hook.result.current.inputRef as { current: unknown }).current = field;
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.currentItem).toBeTruthy();
  return hook;
};

beforeEach(() => {
  focused = false;
  keyboardUp = false;
  keyboardAsks = 0;
  field.focus.mockClear();
  field.blur.mockClear();
  jest.spyOn(Keyboard, 'isVisible').mockImplementation(() => keyboardUp);
});
afterEach(() => {
  jest.restoreAllMocks();
});

it('a tip over the first card holds the keyboard back, and closing the tip brings it up at once', async () => {
  await openWith('hu');
  const tip = renderHook(() => useLearnTip());
  await waitFor(() => expect(tip.result.current).toBe('firstCard'));
  await wait(700);
  expect(field.focus).not.toHaveBeenCalled();
  act(() => closeLearnTip());
  await wait(400);
  expect(keyboardAsks).toBe(1);
});

it('back on the Words tab after a tab switch, the card asks for the keyboard again, before the late retry', async () => {
  await openWith('es');
  await wait(300);
  expect(keyboardAsks).toBe(1);
  keyboardUp = false; // the learner closed the keyboard with Back, the field kept its focus
  act(() => mockScreen.forEach((entry) => { entry.cleanup?.(); entry.cleanup = undefined; }));
  await wait(200);
  await act(async () => {
    mockScreen.forEach((entry) => { entry.cleanup = entry.cb(); });
    await new Promise<void>((resolve) => { setTimeout(resolve, 50); });
  });
  await wait(600);
  expect(keyboardAsks).toBe(2);
  expect(keyboardUp).toBe(true);
});
