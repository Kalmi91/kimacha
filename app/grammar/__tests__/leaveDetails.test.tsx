// Two small old defects of the grammar leave question (feedback sheet follow-up of PR #347):
// 1. the German tense drill's leave question has the 💬 like every other leave question;
// 2. a half-typed answer of the lesson test survives the leave question + "Keep going" (the question stays mounted under it).
// Mock pattern: roundHeader.tenseDrill.test.tsx and lessonTest.feedback.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({}),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import LessonTest from '@/components/grammar/LessonTest';
import { getDb } from '@/lib/database.web';
import { setLanguage, t } from '@/lib/i18n';
import { buildLessonTest } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import TenseDrillScreen from '../tense-drill';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

describe('tense drill: the leave question has the feedback button', () => {
  afterEach(() => setLanguage('en'));

  it('the overlay itself holds the 💬', async () => {
    const db = getDb();
    await db.setOnboarding('en', 'de');
    setLanguage('en');
    (db as any).__setLevelForTest('A1');
    render(<TenseDrillScreen />);
    await flush();
    await press('tensedrill-tense-praesens');
    await press('tensedrill-begin');
    await press('tensedrill-back');
    const overlay = screen.getByTestId('tensedrill-leave-overlay');
    expect(within(overlay).getByLabelText(t().feedback.button)).toBeTruthy();
  });
});

describe('lesson test: a half-typed answer survives the leave question', () => {
  const TOPIC = 'indefinido-regular';
  const NOW = 1700000000000;
  const lesson = lessonFor('es', TOPIC)!;

  it('type, ✕, Keep going: the typed text is still in the field', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    const list = buildLessonTest(lesson, { seed: NOW, learnedLang: 'es', contentLang: 'en' });
    const typed = list.findIndex((q) => q.view.card === 'type');
    expect(typed).toBeGreaterThanOrEqual(0);
    render(
      <ThemeProvider>
        <LessonTest
          lesson={lesson}
          topicId={TOPIC}
          learnedLang="es"
          contentLang="en"
          level="A1"
          previous={null}
          onSave={jest.fn()}
          onBackToSyllabus={jest.fn()}
          onLeave={jest.fn()}
        />
      </ThemeProvider>
    );
    await flush();
    // play the questions before the first typed one rightly
    for (let i = 0; i < typed; i++) {
      const v = list[i].view;
      if (v.card === 'choice') await press(`exam-option-${v.correctIndex}`);
      else if (v.card === 'match') {
        for (let k = 0; k < v.pairs.length; k++) await press(`exam-right-${k}`);
        await press('exam-check');
      } else {
        fireEvent.changeText(screen.getByTestId('exam-input'), (v as { answer: string }).answer);
        await press('exam-check');
      }
      await press('level-test-next');
    }
    fireEvent.changeText(screen.getByTestId('exam-input'), 'half-typed');
    await press('lesson-test-close');
    expect(screen.getByTestId('lesson-test-keep-going')).toBeTruthy();
    await press('lesson-test-keep-going');
    expect(screen.getByTestId('exam-input').props.value).toBe('half-typed');
    (Date.now as jest.Mock).mockRestore();
  });
});
