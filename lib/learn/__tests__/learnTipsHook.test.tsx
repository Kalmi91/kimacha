// The learn session opens the one-time tips only for Hungarian learners: the first card, and a wrong typed answer.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockNoteFirstCard = jest.fn();
const mockNoteWrongAnswer = jest.fn();
jest.mock('@/lib/learnTips', () => ({
  noteFirstCard: () => mockNoteFirstCard(),
  noteWrongAnswer: () => mockNoteWrongAnswer(),
}));
const mockItems = Array.from({ length: 6 }, (_, i) => ({ id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, hu: `szo${i}`, kind: 'word', section: 'Test', order: i }));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'], PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find((item) => item.id === id),
  levelOfItem: (id: string) => (id.startsWith('a1-') ? 'A1' : undefined),
  setPcicTarget: () => {},
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { usePcicSession } from '../usePcicSession';

const day = localDateString();

const openWith = async (source: 'en', target: 'es' | 'hu') => {
  const db = getDb();
  await db.setOnboarding(source, target);
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(5);
  await db.setPcicNewBonus(0, day);
  await db.setNoPileUp(true);
  await db.setMissCap(false);
  await db.setTiredButton(false);
  await db.setFatigueDetector(false);
  const hook = renderHook(() => usePcicSession());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

beforeEach(() => {
  mockNoteFirstCard.mockClear();
  mockNoteWrongAnswer.mockClear();
});

it('a Hungarian target notes the first card, and a wrong typed answer', async () => {
  const hook = await openWith('en', 'hu');
  await waitFor(() => expect(mockNoteFirstCard).toHaveBeenCalled());
  expect(hook.result.current.target).toBe('hu');
  act(() => hook.result.current.setTypedAnswer('zzzzzz'));
  await act(async () => {
    await hook.result.current.handleCheck();
  });
  expect(mockNoteWrongAnswer).toHaveBeenCalledTimes(1);
});

it('a Spanish target shows no tips at all', async () => {
  const hook = await openWith('en', 'es');
  act(() => hook.result.current.setTypedAnswer('zzzzzz'));
  await act(async () => {
    await hook.result.current.handleCheck();
  });
  expect(mockNoteFirstCard).not.toHaveBeenCalled();
  expect(mockNoteWrongAnswer).not.toHaveBeenCalled();
});
