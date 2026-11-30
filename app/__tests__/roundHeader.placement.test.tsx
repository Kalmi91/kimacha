// The placement test has the shared round header (feedback button inside, ✕ as the exit) and the ✕ still asks
// before leaving (the owner's Q8/Q9). Mock pattern: placementFeedback.test.tsx.

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), push: jest.fn() }),
}));

jest.mock('@/lib/exam/placementQuestions', () => ({
  ...jest.requireActual('@/lib/exam/placementQuestions'),
  buildPlacementQuestion: (input: { level: string; position: number; used: Set<string> }) => ({
    kind: 'word',
    level: input.level,
    itemId: `o${100 + input.used.size}`,
    word: 'la ventana',
    options: ['the window', 'the door', 'the wall', 'the roof'],
    correctIndex: 0,
  }),
}));

import { fireEvent, render, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import PlacementScreen from '../placement';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

describe.each(['brand', 'classic'] as const)('placement round header (%s palette)', (palette) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await getDb().setGrammarPalette(palette);
  });

  it('the round header holds the feedback button and the ✕; the ✕ still asks, keep going stays, leave goes back', async () => {
    const s = render(
      <ThemeProvider>
        <PlacementScreen />
      </ThemeProvider>
    );
    await flush();
    const press = async (id: string) => {
      fireEvent.press(s.getByTestId(id));
      await flush();
    };
    const header = s.getByTestId('round-header');
    expect(within(header).getByTestId('placement-close')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(s.queryByText('←')).toBeNull();

    await press('placement-close');
    expect(mockBack).not.toHaveBeenCalled();
    expect(s.getByTestId('placement-leave')).toBeTruthy();
    await press('placement-keep-going');
    expect(s.queryByTestId('placement-leave')).toBeNull();
    await press('placement-close');
    await press('placement-leave');
    expect(mockBack).toHaveBeenCalledTimes(1);
    s.unmount();
  });
});
