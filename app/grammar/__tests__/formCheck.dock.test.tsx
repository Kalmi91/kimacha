// The form check docks its Check (tone check) and Next (tone next) at the bottom with the default labels, and the one
// "I mistyped" button sits under the answer, not in the docked bar. Setup: formCheck.play.test.tsx.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => ({ topic: 'indefinido-irregular' }),
  useFocusEffect: (callback: () => void) => {
    const React = require('react');
    React.useEffect(callback, [callback]);
  },
}));
const mockDocks: any[] = [];
jest.mock('@/components/learn/DockedAction', () => {
  const actual = jest.requireActual('@/components/learn/DockedAction');
  const React = require('react');
  return {
    ...actual,
    __esModule: true,
    default: (p: any) => {
      mockDocks.push(p);
      return React.createElement(actual.default, p);
    },
  };
});

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { formCheckCells, formCheckProgressKey, freshFormCheckState } from '@/lib/grammar/formCheck';
import { setLanguage } from '@/lib/i18n';
import FormCheckScreen from '../form-check/[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(5);
const topicId = 'indefinido-irregular';
const cells = formCheckCells(lessonFor('es', topicId));
const lastDock = () => mockDocks[mockDocks.length - 1];

beforeEach(async () => {
  jest.clearAllMocks();
  mockDocks.length = 0;
  setLanguage('en');
  await getDb().setOnboarding('en', 'es');
  await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, formCheckProgressKey(topicId), 'progress', freshFormCheckState(cells));
});

describe('form check: docked Check / Next and "I mistyped"', () => {
  it('T4 before the answer the dock is the Check (tone check, default label) and nothing sits in the flow', async () => {
    render(<FormCheckScreen />);
    await flush();
    expect(screen.getAllByTestId('learn-dock')).toHaveLength(1);
    expect(lastDock()).toMatchObject({ tone: 'check', testID: 'formcheck-check' });
    expect(lastDock().label).toBeUndefined();
    expect(screen.getAllByTestId('formcheck-check')).toHaveLength(1);
    expect(within(screen.getByTestId('learn-dock')).getByTestId('formcheck-check')).toBeTruthy();
  });

  it('T4 wrong answer: the dock turns to Next (tone next, default label), "I mistyped" is under the answer, not in the bar', async () => {
    render(<FormCheckScreen />);
    await flush();
    fireEvent.changeText(screen.getByTestId('formcheck-input'), 'typo');
    fireEvent.press(screen.getByTestId('formcheck-check'));
    await flush();
    expect(screen.getAllByTestId('learn-dock')).toHaveLength(1);
    expect(lastDock()).toMatchObject({ tone: 'next', testID: 'formcheck-check' });
    expect(lastDock().label).toBeUndefined();
    expect(lastDock().secondary).toBeUndefined();
    expect(screen.getAllByTestId('formcheck-check')).toHaveLength(1);
    expect(screen.getByTestId('grammar-mistyped')).toHaveTextContent('I mistyped');
    expect(within(screen.getByTestId('learn-dock')).queryByTestId('grammar-mistyped')).toBeNull();
  });

  it('T4 right answer: the dock is Next (tone next), no "I mistyped"', async () => {
    render(<FormCheckScreen />);
    await flush();
    fireEvent.changeText(screen.getByTestId('formcheck-input'), cells[0].answer);
    fireEvent.press(screen.getByTestId('formcheck-check'));
    await flush();
    expect(lastDock()).toMatchObject({ tone: 'next' });
    expect(screen.queryByTestId('grammar-mistyped')).toBeNull();
  });
});
