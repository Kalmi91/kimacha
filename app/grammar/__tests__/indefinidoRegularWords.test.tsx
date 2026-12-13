// The merged-lesson regroup (indefinido-regular) still shows the collapsible "Words in the exercises" list.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

describe('indefinido-regular lesson page', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A2');
  });

  it('renders the "Words in the exercises" toggle, closed, and it opens', async () => {
    const view = render(<GrammarLessonScreen />);
    await flush();
    expect(screen.getByText(/Words in the exercises/)).toBeTruthy();
    expect(screen.queryByTestId('grammar-exercise-words')).toBeFalsy();
    fireEvent.press(screen.getByTestId('grammar-exercise-words-toggle'));
    expect(screen.getByTestId('grammar-exercise-words')).toBeTruthy();
    view.unmount();
  });
});
