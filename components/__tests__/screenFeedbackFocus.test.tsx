// A frame draws its corner 💬 only while its screen is focused: a screen under another one in the stack stays mounted
// (and visible on web), so it must not show a second button over the top screen's own.
import { render } from '@testing-library/react-native';

import ScreenFeedback, { ScreenFeedbackFrame } from '@/lib/screenFeedback';

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/components/FeedbackModal', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: (p: { currentCard: string }) => <Text testID="fb">{p.currentCard}</Text>,
  };
});

const frame = () => (
  <ScreenFeedbackFrame>
    <ScreenFeedback level="A1" languagePair="en→es" currentCard="lesson" />
  </ScreenFeedbackFrame>
);

describe('screen feedback frame focus', () => {
  it('a focused screen draws its button', () => {
    mockFocused = true;
    expect(render(frame()).queryAllByTestId('fb')).toHaveLength(1);
  });

  it('a screen that is not focused draws no button, and gets it back when focused again', () => {
    mockFocused = false;
    const r = render(frame());
    expect(r.queryAllByTestId('fb')).toHaveLength(0);
    mockFocused = true;
    r.rerender(frame());
    expect(r.queryAllByTestId('fb')).toHaveLength(1);
  });
});
