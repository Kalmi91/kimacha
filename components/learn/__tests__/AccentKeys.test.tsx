import { fireEvent, render } from '@testing-library/react-native';
import AccentKeys from '../AccentKeys';
import Colors from '@/constants/Colors';
import { grammarColorsFor } from '@/lib/grammarColors';
import { accentKeysFor } from '@/lib/accentKeys';

const keys = accentKeysFor('hu');

it('renders nine keys and reports the pressed letter', () => {
  const onKey = jest.fn();
  const view = render(<AccentKeys keys={keys} onKey={onKey} colors={Colors.light} g={grammarColorsFor('light')} />);
  expect(view.getByTestId('accent-keys')).toBeTruthy();
  for (let i = 0; i < 9; i++) expect(view.getByTestId(`accent-key-${i}`)).toBeTruthy();
  expect(view.queryByTestId('accent-key-9')).toBeNull();
  fireEvent.press(view.getByTestId('accent-key-5'));
  expect(onKey).toHaveBeenCalledWith('ő');
});
