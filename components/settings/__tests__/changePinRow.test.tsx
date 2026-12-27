import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import ChangePinRow from '@/components/settings/ChangePinRow';
import { SESSION_KEY } from '@/lib/cloud/session';

const mockChangePin = jest.fn();
jest.mock('@/lib/cloud/api', () => ({ changePin: (...args: unknown[]) => mockChangePin(...args) }));
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));

function store(session: boolean) {
  const value = session ? JSON.stringify({ name: 'Ana', token: 'tok' }) : null;
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => (k === SESSION_KEY ? value : null) }, configurable: true });
}

afterEach(() => {
  delete (globalThis as any).localStorage;
  mockChangePin.mockReset();
});

const show = () => render(<ChangePinRow Row={({ onPress, children }) => <Pressable onPress={onPress}>{children}</Pressable>} />);

it('is not there without a session', () => {
  store(false);
  show();
  expect(screen.queryByTestId('change-pin-row')).toBeNull();
});

it('sends only a valid new PIN, and says when it is done or why it failed', async () => {
  store(true);
  show();
  fireEvent.press(screen.getByTestId('change-pin-row'));
  fireEvent.changeText(screen.getByTestId('change-pin-current'), '1234');
  fireEvent.changeText(screen.getByTestId('change-pin-new'), '6543');
  await act(async () => void fireEvent.press(screen.getByTestId('change-pin-save')));
  expect(mockChangePin).not.toHaveBeenCalled();

  mockChangePin.mockResolvedValueOnce({ ok: false, error: 'bad_pin' });
  fireEvent.changeText(screen.getByTestId('change-pin-new'), '654321');
  await act(async () => void fireEvent.press(screen.getByTestId('change-pin-save')));
  expect(screen.getByText('Wrong PIN. Try again.')).toBeTruthy();

  mockChangePin.mockResolvedValueOnce({ ok: true, data: {} });
  await act(async () => void fireEvent.press(screen.getByTestId('change-pin-save')));
  expect(mockChangePin).toHaveBeenLastCalledWith('tok', '1234', '654321');
  expect(screen.getByText('Your PIN is changed. Other devices are signed out.')).toBeTruthy();
});
