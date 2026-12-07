// The learn session opens the one-time tips only for Hungarian learners: the first word card, and a wrong typed
// answer or an empty-field Check (the "what now?" moment).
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
const mockNoteLevelChip = jest.fn();
jest.mock('@/lib/learnTips', () => ({
  LEVEL_TIP_AFTER: 3,
  noteLevelChip: () => mockNoteLevelChip(),
  noteFirstCard: () => mockNoteFirstCard(),
  noteWrongAnswer: () => mockNoteWrongAnswer(),
}));
let mockKind = 'word';
const mockItems = Array.from({ length: 6 }, (_, i) => ({
  id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, hu: `szo${i}`, section: 'Test', order: i,
  get kind() { return mockKind; },
}));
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
  await db.setIntroCard(false); // the A1 intro card has its own tests (pcicIntroCard, introCardSession)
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

const check = async (hook: Awaited<ReturnType<typeof openWith>>, typed: string) => {
  act(() => hook.result.current.setTypedAnswer(typed));
  await act(async () => {
    await hook.result.current.handleCheck();
  });
};

beforeEach(() => {
  mockKind = 'word';
  mockNoteFirstCard.mockClear();
  mockNoteWrongAnswer.mockClear();
  mockNoteLevelChip.mockClear();
});

it('a Hungarian target notes the first card, and a wrong typed answer', async () => {
  const hook = await openWith('en', 'hu');
  await waitFor(() => expect(mockNoteFirstCard).toHaveBeenCalled());
  expect(hook.result.current.target).toBe('hu');
  await check(hook, 'zzzzzz');
  expect(mockNoteWrongAnswer).toHaveBeenCalledTimes(1);
});

it('an empty-field Check with a Hungarian target notes the what-now tip once', async () => {
  const hook = await openWith('en', 'hu');
  expect(hook.result.current.currentItem).toBeTruthy();
  await check(hook, '');
  expect(hook.result.current.grade).toBeTruthy();
  expect(mockNoteWrongAnswer).toHaveBeenCalledTimes(1);
});

it('a Spanish target shows no tips at all, typed wrong or empty', async () => {
  const hook = await openWith('en', 'es');
  expect(hook.result.current.target).toBe('es');
  expect(hook.result.current.currentItem).toBeTruthy();
  await check(hook, 'zzzzzz');
  expect(hook.result.current.grade).toBeTruthy();
  const again = await openWith('en', 'es');
  await check(again, '');
  expect(again.result.current.grade).toBeTruthy();
  expect(mockNoteFirstCard).not.toHaveBeenCalled();
  expect(mockNoteWrongAnswer).not.toHaveBeenCalled();
});

it('a sentence first card does not note the first-card tip', async () => {
  mockKind = 'sentence';
  const hook = await openWith('en', 'hu');
  expect(hook.result.current.currentItem?.kind).toBe('sentence');
  expect(mockNoteFirstCard).not.toHaveBeenCalled();
});

// Grades `n` cards (typed wrong, then Next) and waits until the next card is answerable.
const gradeCards = async (hook: Awaited<ReturnType<typeof openWith>>, n: number) => {
  for (let i = 0; i < n; i++) {
    await check(hook, 'zzzzzz');
    await act(async () => {
      await hook.result.current.handleGrade('again');
    });
    await waitFor(() => expect(hook.result.current.grade).toBeFalsy());
  }
};

it.each(['es', 'hu'] as const)('a %s target notes the level tip only after LEVEL_TIP_AFTER graded cards', async (target) => {
  const hook = await openWith('en', target);
  expect(hook.result.current.currentItem).toBeTruthy();
  expect(mockNoteLevelChip).not.toHaveBeenCalled();
  await gradeCards(hook, 2);
  expect(hook.result.current.sessionAnswered).toBe(2);
  expect(mockNoteLevelChip).not.toHaveBeenCalled();
  await gradeCards(hook, 1);
  await waitFor(() => expect(mockNoteLevelChip).toHaveBeenCalled());
  expect(hook.result.current.sessionAnswered).toBe(3);
});
