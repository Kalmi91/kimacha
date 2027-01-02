// The one question about sharing the steps, and its two switches in Settings.
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

let mockAsked = false;
let mockCode: string | null = null;
const mockSetTrail = jest.fn((on: boolean) => void (mockCode = on ? 'abcdefgh' : null));
const mockSetCounts = jest.fn();
let mockPossible = true;
jest.mock('@/lib/steps', () => ({
  trailAsked: () => mockAsked,
  trailCode: () => mockCode,
  setTrail: (on: boolean) => mockSetTrail(on),
  stepsPossible: () => mockPossible,
  countsOn: () => true,
  setCounts: (on: boolean) => mockSetCounts(on),
}));
let mockSegments = ['(tabs)'];
jest.mock('expo-router', () => ({ useSegments: () => mockSegments }));

import StepsSheet from '@/components/StepsSheet';
import StepsRows from '@/components/settings/StepsRows';
import { ThemeProvider } from '@/lib/ThemeContext';

beforeEach(() => {
  mockAsked = false;
  mockCode = null;
  mockPossible = true;
  mockSegments = ['(tabs)'];
  jest.clearAllMocks();
});

const Row = ({ children }: { children: ReactNode }) => <View>{children}</View>;
const show = async (props = { returning: true, waiting: false }) => render(<ThemeProvider><StepsSheet {...props} /></ThemeProvider>);

it.each([['steps-yes', true], ['steps-no', false]])('%s is the answer and closes it', async (button, yes) => {
  await show();
  await fireEvent.press(await screen.findByTestId(button));
  expect(mockSetTrail).toHaveBeenCalledWith(yes);
  expect(screen.queryByTestId('steps-sheet')).toBeNull();
});

it('stays away in the first start, behind another window, over a lesson, and after an answer', async () => {
  await show({ returning: false, waiting: false });
  expect(screen.queryByTestId('steps-sheet')).toBeNull();
  await show({ returning: true, waiting: true });
  expect(screen.queryByTestId('steps-sheet')).toBeNull();
  mockSegments = ['grammar', '[topic]'];
  await show();
  expect(screen.queryByTestId('steps-sheet')).toBeNull();
  mockSegments = ['(tabs)'];
  mockAsked = true;
  await show();
  expect(screen.queryByTestId('steps-sheet')).toBeNull();
});

it('the settings switch both layers and show the code', async () => {
  await render(<ThemeProvider><StepsRows Row={Row} /></ThemeProvider>);
  await fireEvent(await screen.findByTestId('settings-steps-trail'), 'valueChange', true);
  expect(screen.getByTestId('settings-steps-trail-hint')).toHaveTextContent(/abcdefgh/);
  await fireEvent(screen.getByTestId('settings-steps-counts'), 'valueChange', false);
  expect(mockSetCounts).toHaveBeenCalledWith(false);
});

it('a build that sends nothing has no switches', async () => {
  mockPossible = false;
  await render(<ThemeProvider><StepsRows Row={Row} /></ThemeProvider>);
  expect(screen.queryByTestId('settings-steps-trail')).toBeNull();
});
