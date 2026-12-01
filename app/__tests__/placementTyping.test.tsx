// The typing round of the Hungarian placement test (B2 and C1 only). The ladder and the saving: placement.test.tsx.

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: jest.fn() }),
}));

jest.mock('@/lib/exam/placementQuestions', () => ({
  ...jest.requireActual('@/lib/exam/placementQuestions'),
  buildPlacementQuestion: (input: { level: string; position: number; used: Set<string> }) =>
    input.position % 2 === 1
      ? { kind: 'gap', level: input.level, topicId: 'presente-regular', itemId: `g${input.used.size}`, sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 }
      : { kind: 'word', level: input.level, itemId: `o${100 + input.used.size}`, word: 'la ventana', options: ['the window', 'the door', 'the wall', 'the roof'], correctIndex: 0 },
}));

const mockAnswers = ['gyönyörű', 'bögre', 'szék', 'víz', 'kávé'];
jest.mock('@/lib/exam/placementTyping', () => ({
  ...jest.requireActual('@/lib/exam/placementTyping'),
  buildTypingQuestions: () => ['gyönyörű', 'bögre', 'szék', 'víz', 'kávé'].map((answer, i) => ({ itemId: `t${i}`, prompt: `meaning ${i}`, answer })),
}));

import { fireEvent, render } from '@testing-library/react-native';

import { setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { LearnerProvider, LearnerStore } from '@/lib/learner';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

type Screen = ReturnType<typeof render>;

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

/** Mounts the screen for a learner of `target`. */
const mount = async (target: 'hu' | 'es'): Promise<Screen> => {
  setPcicTarget(target, 'en');
  await getDb().setOnboarding('en', target);
  const store = new LearnerStore();
  await store.refresh(['direction']);
  const screen = render(
    <LearnerProvider store={store}>
      <PlacementScreen />
    </LearnerProvider>,
  );
  await flush();
  return screen;
};

/** Answers the multiple-choice questions: the first `right` ones correctly, the rest "I don't know" (all right = C1, 18 right then wrong = B2, 12 right then wrong = B1). */
const playChoice = async (screen: Screen, right: number) => {
  for (let n = 0; n < 40 && screen.queryByTestId('placement-dont-know'); n++) await press(screen, n < right ? 'placement-option-0' : 'placement-dont-know');
};

const type = async (screen: Screen, text: string) => {
  fireEvent.changeText(screen.getByTestId('exam-input'), text);
  await press(screen, 'exam-check');
};

afterAll(() => setPcicTarget('es'));

describe('PlacementScreen: typing round', () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockReplace.mockClear();
  });

  it('Hungarian, placed at B2, five "I don\'t know": the level below is suggested, B2 stays one tap away', async () => {
    const screen = await mount('hu');
    await playChoice(screen, 18);
    expect(screen.getByTestId('exam-input')).toBeTruthy();
    for (let n = 0; n < 5; n++) await press(screen, 'exam-dont-know');

    expect(screen.getByTestId('placement-result').props.children).toBe('Suggested start: B1');
    expect(screen.getByTestId('placement-typing-note')).toBeTruthy();
    expect(screen.queryByTestId('placement-lower')).toBeNull();
    await press(screen, 'placement-start-placed');
    expect(await getDb().getPcicLevel()).toBe('B2');
  });

  it('Hungarian, placed at B2, the right words typed: B2 stays, the score is in the breakdown', async () => {
    const screen = await mount('hu');
    await playChoice(screen, 18);
    for (const word of mockAnswers) await type(screen, word);

    expect(screen.getByTestId('placement-result').props.children).toBe('Suggested start: B2');
    expect(screen.queryByTestId('placement-typing-note')).toBeNull();
    expect(String(screen.getByTestId('placement-breakdown').props.children)).toContain('typing 5/5');
  });

  it('no typing part for Spanish at B2, nor for Hungarian at B1', async () => {
    const es = await mount('es');
    await playChoice(es, 18);
    expect(es.queryByTestId('exam-input')).toBeNull();
    expect(es.getByTestId('placement-result')).toBeTruthy();
    es.unmount();

    const hu = await mount('hu');
    await playChoice(hu, 12);
    expect(hu.queryByTestId('exam-input')).toBeNull();
    expect(hu.getByTestId('placement-result').props.children).toBe('Suggested start: B1');
    expect(hu.queryByTestId('placement-typing-note')).toBeNull();
  });
});
