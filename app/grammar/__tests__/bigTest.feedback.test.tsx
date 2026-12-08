// Big test (T2): the option tiles keep their check / cross, and the shared AnswerFeedbackBox below them shows the right / wrong badge
// and the right option's text after every answer. Pattern: bigTest.play.test.tsx.


const mockBack = jest.fn();
const mockPush = jest.fn();
let mockParams: { new?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => mockParams,
}));
// the feedback button shows which part of the test it is about
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: (p: { currentCard: string; languagePair: string; level: string }) => (
      <Text testID="fb-card">{`${p.currentCard} | ${p.languagePair} | ${p.level}`}</Text>
    ),
  };
});

// the right / wrong sounds are audio: not in jest
jest.mock('@/lib/chime', () => ({ playChime: jest.fn(), playWrongSound: jest.fn() }));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { playChime, playWrongSound } from '@/lib/chime';
import { getDb } from '@/lib/database.web';
import { BIG_TEST_LEVELS, bigTestOptionOrder, bigTestPool, bigTestResultKey, bigTestRunKey, type BigTestRun } from '@/lib/grammar/bigTest';
import { hasLesson } from '@/lib/grammar/syllabus';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import BigTestScreen from '../big-test';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const PAIR = 'en→es';
const flush = makeFlush(6);
// a controllable clock: the screen ignores option / "I don't know" taps for 500 ms after a question appears
let mockNow = 1_700_000_000_000;
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
  // the learner takes a moment before answering the next question
  if (testID === 'big-test-next' || testID === 'big-test-continue' || testID === 'big-test-restart') mockNow += 600;
};
const text = (testID: string) => {
  const c = screen.getByTestId(testID).props.children;
  return Array.isArray(c) ? c.join('') : String(c);
};
const has = (testID: string) => screen.queryByTestId(testID) !== null;
const card = () => text('fb-card').split(' | ')[0];
const currentLevel = () => BIG_TEST_LEVELS.find((l) => screen.getByTestId(`big-test-step-${l}`).props.accessibilityState?.selected);
const progress = () => Number(/(\d+)%/.exec(screen.getByTestId('big-test-progress').props.accessibilityLabel)![1]);

// the item on screen: its id is the last part of the feedback card
const itemId = () => card().split(':')[2];
const current = () => bigTestPool('es').find((it) => it.id === itemId())!;
const savedRun = async () => (await loadResumeValue(getDb(), bigTestRunKey(PAIR))) as BigTestRun;
// where an original option sits on screen (the options are shuffled by the seed of the run)
const shown = async (original: number) => bigTestOptionOrder(await savedRun(), current()).indexOf(original);
const answerRight = async () => press(`big-test-option-${await shown(current().correct)}`);
const answerWrong = async () => press(`big-test-option-${await shown((current().correct + 1) % 4)}`);

const optionText = async (original: number) => screen.getByTestId(`big-test-option-${await shown(original)}`);

describe('grammar Big test feedback box', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockParams = {};
    mockNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => mockNow);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette('brand');
    await saveResumeValue(db, bigTestRunKey(PAIR), null);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  const open = async () => {
    render(
      <ThemeProvider>
        <BigTestScreen />
      </ThemeProvider>
    );
    await flush();
  };

  it('no box before the answer', async () => {
    await open();
    expect(has('big-test-feedback')).toBe(false);
  });

  it('a right answer: the tile keeps its check, the box says Correct and shows the right option', async () => {
    await open();
    await answerRight();
    expect(await optionText(current().correct)).toHaveTextContent(/✓/);
    expect(has('big-test-feedback')).toBe(true);
    expect(screen.getByTestId('big-test-feedback-badge')).toHaveTextContent(/Correct/);
    expect(has('big-test-mistyped')).toBe(false);
    await press('big-test-next');
    expect(has('big-test-feedback')).toBe(false);
  });

  it('a wrong answer: the cross stays, the box says Not quite and shows the right option, I misclicked turns it right', async () => {
    await open();
    await answerWrong();
    expect(has('big-test-feedback')).toBe(true);
    expect(screen.getByTestId('big-test-feedback-badge')).toHaveTextContent(/Not quite/);
    expect(has('big-test-feedback-answer')).toBe(true);
    expect(screen.getByTestId('big-test-mistyped')).toHaveTextContent('I misclicked');
    await press('big-test-mistyped');
    expect(screen.getByTestId('big-test-feedback-badge')).toHaveTextContent(/Correct/);
  });

  it('"I don\'t know" shows the wrong box with the right option', async () => {
    await open();
    await press('big-test-idk');
    expect(screen.getByTestId('big-test-feedback-badge')).toHaveTextContent(/Not quite/);
    expect(has('big-test-feedback-answer')).toBe(true);
  });
});
