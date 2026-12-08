// The close button X of the grammar Small test after a restored return: with no history entry it must still leave
// (to the course tab); with one it goes back. Setup copied from smallTest.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/chime', () => ({ playChime: jest.fn((done?: () => void) => done?.()) }));
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace, canGoBack: () => mockCanGoBack }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(() => {
      cb();
    }, []);
  },
  useLocalSearchParams: () => ({ level: 'a1' }),
}));
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>fb</Text> };
});
jest.mock('@/lib/grammar/syllabus', () => {
  const actual = jest.requireActual('@/lib/grammar/syllabus');
  const base = require('@/lib/__tests__/fixtures/legacy-lesson.json');
  const defs = ['lt-0', 'lt-1', 'lt-2', 'lt-3'].map((id, i) => ({ id, level: 'A1', title: `T${i}`, tier: 'core' }));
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
    getGrammarTier: () => 'core',
  };
});

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { ThemeProvider } from '@/lib/ThemeContext';
import SmallTestScreen from '../small-test';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

describe('grammar small test close after a restored return', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    render(
      <ThemeProvider>
        <SmallTestScreen />
      </ThemeProvider>
    );
    await flush();
  });

  it('X goes to the course tab when there is no history entry', async () => {
    mockCanGoBack = false;
    fireEvent.press(screen.getByTestId('small-test-close'));
    await flush();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/course');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('X goes back when there is a history entry', async () => {
    mockCanGoBack = true;
    fireEvent.press(screen.getByTestId('small-test-close'));
    await flush();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
