// The grammar level test: the result card has the replay button (level-test-speak). A press speaks the same text with the same
// language again and changes nothing else (no evidence, no chime, no counter move); Next still advances.
// Mock pattern: levelTest.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ level: 'A1' }),
}));

jest.mock('@/lib/grammar/syllabus', () => {
  const actual = jest.requireActual('@/lib/grammar/syllabus');
  const base = require('@/lib/__tests__/fixtures/legacy-lesson.json');
  const defs = [
    { id: 'lt-0', level: 'A1', title: 'Alpha topic', tier: 'core-plus' },
    { id: 'lt-1', level: 'A1', title: 'Beta topic', tier: 'core' },
  ];
  const lessons: Record<string, unknown> = {};
  for (const d of defs) {
    lessons[d.id] = {
      ...base,
      topic: d.id,
      level: d.level,
      items: base.items.map((it: { id: string; sentence: string }) => ({ ...it, id: `${d.id}-${it.id}`, sentence: `${d.id}: ${it.sentence}` })),
    };
  }
  const topics = defs.map((d) => ({ id: d.id, level: d.level, unit: 'u', title: { en: d.title }, blurb: { en: '' } }));
  return {
    ...actual,
    syllabusLevels: () => ['A1'],
    syllabusForLevel: (level: string) => topics.filter((tp) => tp.level === level),
    hasLesson: (_lang: string, id: string) => id in lessons,
    lessonFor: (_lang: string, id: string) => lessons[id],
    getGrammarTier: (id: string) => defs.find((d) => d.id === id)?.tier ?? 'full',
  };
});

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { playChime } from '@/lib/chime';
import { speak } from '@/lib/speech';
import { lessonFor } from '@/lib/grammar/syllabus';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { levelRoundKey, levelShownKey } from '@/lib/grammar/levelTest';
import { saveResumeValue } from '@/lib/resumeStore';
import { GRAMMAR_RANDOM_KEY, evidenceFromRows } from '@/lib/grammar/randomRound';
import { ThemeProvider } from '@/lib/ThemeContext';
import LevelTestScreen from '../level-test';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};
const text = (testID: string) => {
  const c = screen.getByTestId(testID).props.children;
  return Array.isArray(c) ? c.join('') : String(c);
};
const evidenceNow = async () => evidenceFromRows(await getDb().getGameProgress(GRAMMAR_RANDOM_KEY));

describe.each(['brand', 'classic'] as const)('level test: replay button (%s palette)', (palette) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    await saveResumeValue(db, levelRoundKey('en→es', 'A1'), null);
    await saveResumeValue(db, levelShownKey('en→es', 'A1'), null);
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  it('shows level-test-speak after an answer; a press speaks the same text again and changes nothing else; Next still advances', async () => {
    render(
      <ThemeProvider>
        <LevelTestScreen />
      </ThemeProvider>
    );
    await flush();
    const questions: LessonTestQuestion[] = ['lt-0', 'lt-1'].flatMap((topic) =>
      buildLessonTest(lessonFor('es', topic)!, { seed: SEED, learnedLang: 'es', contentLang: 'en', size: 9999 })
    );
    const sentence = text('exam-text');
    const q = questions.find((x) => x.view.card === 'choice' && x.view.text === sentence)!;
    const v = q.view;
    if (v.card !== 'choice') throw new Error('choice only');
    expect(screen.queryByTestId('level-test-speak')).toBeNull();
    await press(`exam-option-${v.correctIndex}`);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenLastCalledWith(q.say, 'es-MX');
    const evidenceBefore = await evidenceNow();
    await press('level-test-speak');
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak).toHaveBeenLastCalledWith(q.say, 'es-MX');
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(await evidenceNow()).toEqual(evidenceBefore);
    expect(text('level-test-header')).toBe('A1 · 1/20');
    await press('level-test-next');
    expect(text('level-test-header')).toBe('A1 · 2/20');
    expect(screen.queryByTestId('level-test-speak')).toBeNull();
  });
});
