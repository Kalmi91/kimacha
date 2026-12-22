// Someone who has just signed up never gets the testers' thank-you popup: both ways out of the onboarding mark it as seen.
// A level chosen later on the placement test (from the level picker) leaves it alone.

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: require('../../app.json').expo.version } },
}));

const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (key: string) => mockFlags.has(key),
  setFlag: (key: string) => void mockFlags.add(key),
}));

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, push: jest.fn() }),
  router: { replace: (...args: unknown[]) => mockReplace(...args), back: () => mockBack(), push: jest.fn() },
}));

jest.mock('@/lib/exam/placementQuestions', () => ({
  ...jest.requireActual('@/lib/exam/placementQuestions'),
  buildPlacementQuestion: (input: { level: string; position: number; used: Set<string> }) =>
    input.position % 2 === 1
      ? { kind: 'gap', level: input.level, topicId: 'presente-regular', itemId: `g${input.used.size}`, sentence: 'Yo ___ español.', options: ['hablo', 'hablas', 'habla'], correctIndex: 0 }
      : { kind: 'word', level: input.level, itemId: `o${100 + input.used.size}`, word: 'la ventana', options: ['the window', 'the door', 'the wall', 'the roof'], correctIndex: 0 },
}));

import { act, fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { thanksDue } from '@/lib/thanksPopup';
import OnboardingScreen from '../onboarding';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

const chooseBeginner = async () => {
  const screen = render(<PlacementScreen />);
  await flush();
  fireEvent.press(screen.getByTestId('placement-beginner'));
  await flush();
};

describe('the thank-you popup and a new user', () => {
  beforeEach(() => {
    mockFlags.clear();
    mockBack.mockClear();
    mockReplace.mockClear();
  });

  // First, while the database still has no saved direction.
  it('the placement test from the onboarding: not due afterwards', async () => {
    expect(thanksDue()).toBe(true);
    await chooseBeginner();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(thanksDue()).toBe(false);
  });

  it('the end of the onboarding (level chosen): not due afterwards', async () => {
    expect(thanksDue()).toBe(true);
    const view = render(<OnboardingScreen />);
    for (const label of ['English', 'Magyar', 'Get started', "Let's start", 'Continue']) fireEvent.press(view.getByText(label));
    await act(async () => { fireEvent.press(view.getByText('A1')); });
    await flush();
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    expect(thanksDue()).toBe(false);
  });

  it('the placement test from the level picker (already onboarded): still due', async () => {
    await getDb().setOnboarding('en', 'es');
    await chooseBeginner();
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(thanksDue()).toBe(true);
  });
});
