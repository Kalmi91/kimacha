// A frame draws its corner 💬 only while its screen is focused: a screen under another one in the stack stays mounted
// (and visible on web), so it must not show a second button over the top screen's own.
import { createContext } from 'react';
import { render } from '@testing-library/react-native';

import ScreenFeedback, { ScreenFeedbackFrame } from '@/lib/screenFeedback';

let mockFocused = true;
// The frame sits outside every provider (focused by the mockFocused flag); a screen inside <ScreenFocus> has its own value.
const mockScreenFocus = createContext<boolean | null>(null);
jest.mock('expo-router', () => ({ useIsFocused: () => require('react').useContext(mockScreenFocus) ?? mockFocused }));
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

  it('two screens in one frame: the unfocused one, registered last, does not take the button', () => {
    mockFocused = true;
    const r = render(
      <ScreenFeedbackFrame>
        <ScreenFeedback level="A1" languagePair="en→es" currentCard="lesson" />
        <mockScreenFocus.Provider value={false}>
          <ScreenFeedback level="A1" languagePair="en→es" currentCard="under" />
        </mockScreenFocus.Provider>
      </ScreenFeedbackFrame>,
    );
    expect(r.queryAllByTestId('fb').map((n) => n.props.children)).toEqual(['lesson']);
  });
});
