// The way to the board of letters on the Grammar tab: only in the courses without a lesson on the letters, only on A1.

const mockPush = jest.fn();
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { getDb } from '@/lib/database.web';
import { grammarTabLevelKey } from '@/lib/grammar/levelTestRoute';
import { hasLesson, lessonFor, syllabusLevels, syllabusForLevel } from '@/lib/grammar/syllabus';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);

const open = async (source: string, target: 'es' | 'en' | 'de' | 'hu', palette: 'brand' | 'classic' = 'brand') => {
  const db = getDb();
  await db.setOnboarding(source, target);
  await db.setGrammarPalette(palette);
  await saveResumeValue(db, grammarTabLevelKey(`${source}→${target}`), 'A1');
  render(
    <ThemeProvider>
      <GrammarSyllabusScreen />
    </ThemeProvider>
  );
  await flush();
};

afterAll(() => getDb().setOnboarding('en', 'es'));

it.each([
  ['en', 'es', 'brand'],
  ['en', 'es', 'classic'],
  ['es', 'en', 'brand'],
] as const)('%s to %s (%s): opens the board, on A1 only', async (source, target, palette) => {
  await open(source, target, palette);
  fireEvent.press(screen.getByTestId('grammar-sounds'));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/grammar/sounds', params: { lang: target } });
  fireEvent.press(screen.getByTestId('grammar-level-A2'));
  await flush();
  expect(screen.queryByTestId('grammar-sounds')).toBeNull();
});

it.each([['es', 'hu'], ['en', 'de']] as const)('%s to %s: the board is in a lesson instead', async (source, target) => {
  await open(source, target);
  expect(screen.queryByTestId('grammar-sounds')).toBeNull();
  const lessons = syllabusLevels(target).flatMap((level) => syllabusForLevel(level, target)).filter((topic) => hasLesson(target, topic.id));
  expect(lessons.some((topic) => lessonFor(target, topic.id)?.body.some((block) => block.kind === 'sounds'))).toBe(true);
});
