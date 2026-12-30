// Settings: the one place to change the level.
import { fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';

import LevelChoice from '@/components/settings/LevelChoice';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: (to: string) => mockPush(to) }),
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));

const flush = makeFlush(6);

it('shows the saved level and saves a tapped one', async () => {
  await getDb().setOnboarding('hu', 'es');
  await getDb().setPcicLevel('A2');
  const view = render(<ThemeProvider><LevelChoice Row={({ children }) => <View>{children}</View>} /></ThemeProvider>);
  await flush();
  expect(view.getByTestId('settings-level-A2').props.accessibilityState).toEqual({ checked: true });
  fireEvent.press(view.getByTestId('settings-level-B1'));
  await flush();
  expect(view.getByTestId('settings-level-B1').props.accessibilityState).toEqual({ checked: true });
  expect(await getDb().getPcicLevel()).toBe('B1');
  fireEvent.press(view.getByTestId('placement-entry'));
  expect(mockPush).toHaveBeenCalledWith('/placement');
  view.unmount();
});
