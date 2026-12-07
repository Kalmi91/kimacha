// The big test's Next (and the "I mistyped" under it) dock above the keyboard like the other grammar rounds: the bar
// is `learn-dock`, the screen draws no Next inside its scroller, and the presses do what they did (move on / count it right).
// Setup copied from bigTest.play.test.tsx.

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

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { bigTestOptionOrder, bigTestPool, bigTestResultKey, bigTestRunKey, type BigTestRun } from '@/lib/grammar/bigTest';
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
const card = () => text('fb-card').split(' | ')[0];

// the item on screen: its id is the last part of the feedback card
const itemId = () => card().split(':')[2];
const current = () => bigTestPool('es').find((it) => it.id === itemId())!;
const savedRun = async () => (await loadResumeValue(getDb(), bigTestRunKey(PAIR))) as BigTestRun;
// where an original option sits on screen (the options are shuffled by the seed of the run)
const shown = async (original: number) => bigTestOptionOrder(await savedRun(), current()).indexOf(original);
const answerRight = async () => press(`big-test-option-${await shown(current().correct)}`);
const answerWrong = async () => press(`big-test-option-${await shown((current().correct + 1) % 4)}`);

const dock = () => screen.getByTestId('learn-dock');

describe('grammar Big test: Next docks above the keyboard', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockParams = {};
    mockNow = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => mockNow);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await saveResumeValue(db, bigTestRunKey(PAIR), null);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
    render(
      <ThemeProvider>
        <BigTestScreen />
      </ThemeProvider>
    );
    await flush();
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  it('a right answer: Next is on the docked bar, not in the scroller, and moves on', async () => {
    expect(screen.queryByTestId('learn-dock')).toBeNull();
    const first = itemId();
    await answerRight();
    expect(within(dock()).getByTestId('big-test-next')).toBeTruthy();
    expect(within(screen.getByTestId('big-test-scroll')).queryByTestId('big-test-next')).toBeNull();
    expect(screen.queryByTestId('big-test-mistyped')).toBeNull();
    await press('big-test-next');
    expect(itemId()).not.toBe(first);
    expect(screen.queryByTestId('learn-dock')).toBeNull();
  });

  it('a wrong answer: Next and "I mistyped" are both on the docked bar, and the mistyped press counts it right once', async () => {
    await answerWrong();
    expect(within(dock()).getByTestId('big-test-next')).toBeTruthy();
    expect(within(dock()).getByTestId('big-test-mistyped')).toBeTruthy();
    expect(within(screen.getByTestId('big-test-scroll')).queryByTestId('big-test-mistyped')).toBeNull();
    await press('big-test-mistyped');
    expect(screen.queryByTestId('big-test-mistyped')).toBeNull();
    expect(text('big-test-mistyped-done')).toBe('Counted as right');
    const saved = await savedRun();
    expect(saved.answers[0]).toMatchObject({ right: true, mistyped: true });
  });
});
