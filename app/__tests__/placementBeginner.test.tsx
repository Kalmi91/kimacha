// The "Complete beginner?" shortcut on the placement test: shown until the first correct answer, saves the
// lowest level and leaves. Harness as in placement.test.tsx.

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

import { fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

type Screen = ReturnType<typeof render>;

const press = async (screen: Screen, testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

describe('PlacementScreen beginner shortcut (onboarding: no saved direction yet)', () => {
  it('records the direction and level A1 and goes to the tabs', async () => {
    const screen = render(<PlacementScreen />);
    await flush();
    await press(screen, 'placement-beginner');

    expect(await getDb().getOnboarding()).toEqual({ source: 'en', target: 'es' });
    expect(await getDb().getPcicLevel()).toBe('A1');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('PlacementScreen beginner shortcut', () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockReplace.mockClear();
  });

  it('with a saved direction: saves A1, goes back, no word card changes', async () => {
    const before = await getDb().getPcicCards();
    const screen = render(<PlacementScreen />);
    await flush();
    expect(screen.getByTestId('placement-beginner')).toBeTruthy();
    expect(screen.getByText('Complete beginner? Start at A1')).toBeTruthy();
    await press(screen, 'placement-beginner');

    expect(await getDb().getPcicLevel()).toBe('A1');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(await getDb().getPcicCards()).toEqual(before);
  });

  it('stays after "I don\'t know", is gone after the first correct answer and stays gone', async () => {
    const screen = render(<PlacementScreen />);
    await flush();
    await press(screen, 'placement-dont-know');
    expect(screen.getByTestId('placement-beginner')).toBeTruthy();

    await press(screen, 'placement-option-0');
    expect(screen.queryByTestId('placement-beginner')).toBeNull();
    await press(screen, 'placement-dont-know');
    expect(screen.queryByTestId('placement-beginner')).toBeNull();
    await press(screen, 'placement-dont-know');
    expect(screen.queryByTestId('placement-beginner')).toBeNull();
  });

  it('all wrong to the end: the result screen has no beginner button', async () => {
    const screen = render(<PlacementScreen />);
    await flush();
    for (let n = 0; n < 40 && screen.queryByTestId('placement-dont-know'); n++) await press(screen, 'placement-dont-know');

    expect(screen.getByTestId('placement-result')).toBeTruthy();
    expect(screen.queryByTestId('placement-beginner')).toBeNull();
  });
});
