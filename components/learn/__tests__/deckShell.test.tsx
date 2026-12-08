jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import Colors from '@/constants/Colors';
import DeckShell from '../DeckShell';

const onPress = jest.fn();
const props = {
  colors: Colors.light,
  backTestID: 'x-back',
  title: 'Deck title',
  onBack: jest.fn(),
  level: 'A1' as const,
  done: { title: 'All finished', buttonLabel: 'Go back', onPress, feedbackCard: 'x:done' },
  dockH: 10,
  dockLift: 0,
};

describe('DeckShell', () => {
  beforeEach(() => onPress.mockClear());

  it('loading shows a spinner and no header', () => {
    const view = render(<DeckShell {...props} state="loading" />);
    expect(view.queryByTestId('x-back')).toBeNull();
    expect(view.queryByText('Deck title')).toBeNull();
  });

  it('done shows the header, the done title and a button that calls its handler once', () => {
    const view = render(<DeckShell {...props} state="done" />);
    expect(view.getByTestId('x-back')).toBeTruthy();
    expect(view.getByText('🎉')).toBeTruthy();
    expect(view.getByText('All finished')).toBeTruthy();
    fireEvent.press(view.getByText('Go back'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('round shows the header, the children, the dock and the feedback node', () => {
    const view = render(
      <DeckShell {...props} state="round" dock={<Text>the dock</Text>} feedback={<Text>the feedback</Text>}>
        <Text>the card</Text>
      </DeckShell>
    );
    expect(view.getByTestId('x-back')).toBeTruthy();
    expect(view.getByText('the card')).toBeTruthy();
    expect(view.getByText('the dock')).toBeTruthy();
    expect(view.getByText('the feedback')).toBeTruthy();
    expect(view.queryByText('All finished')).toBeNull();
  });
});
