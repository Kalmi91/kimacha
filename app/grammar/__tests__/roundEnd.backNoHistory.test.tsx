// Web feedback 824: after a reload there is no history entry, so the round-end "back to grammar" button did nothing.
// With no history it must leave to the course tab; with history it goes back.

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = false;
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: mockReplace, canGoBack: () => mockCanGoBack }),
}));
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

import { View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarRoundEnd from '@/components/grammar/GrammarRoundEnd';

const show = () =>
  render(
    <GrammarRoundEnd
      score={{ correct: 4, total: 5 }}
      progressRows={[]}
      roundStats={null}
      prevPct={null}
      header={<View />}
      lessonScoreOf={() => 80}
      setPhase={jest.fn()}
      setScore={jest.fn()}
    />
  );

describe('round end back with and without history', () => {
  beforeEach(() => jest.clearAllMocks());

  it('no history: back leaves to the course tab', () => {
    mockCanGoBack = false;
    show();
    fireEvent.press(screen.getByTestId('grammar-back-course'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/course');
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('with history: back goes back', () => {
    mockCanGoBack = true;
    show();
    fireEvent.press(screen.getByTestId('grammar-back-course'));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
