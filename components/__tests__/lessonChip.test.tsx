// LessonChip: a button with a selected state, at least 44 px high, the skin's accent when selected, in Night, classic and brutal.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { LessonChip } from '../grammar/LessonChip';
import Colors from '@/constants/Colors';
import { grammarColorsFor } from '@/lib/grammarColors';

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));

describe.each([
  ['classic', 'light'],
  ['classic dark', 'dark'],
  ['brutal', 'brand-light'],
  ['night', 'night-dark'],
] as const)('LessonChip, %s skin', (_name, theme) => {
  beforeEach(() => {
    mockTheme = theme;
  });
  const g = () => grammarColorsFor(theme as never);
  const card = () => (Colors as Record<string, { card: string; text: string }>)[theme]?.card;

  it('is a button that reports its selected state and presses', () => {
    const onPress = jest.fn();
    render(<LessonChip label="querer" selected onPress={onPress} testID="c" />);
    const chip = screen.getByRole('button', { name: 'querer' });
    expect(chip.props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
    render(<LessonChip label="saber" selected={false} onPress={onPress} testID="d" />);
    expect(screen.getByTestId('d').props.accessibilityState).toEqual({ selected: false });
  });

  it('is at least 44 px high', () => {
    render(<LessonChip label="ir" selected={false} onPress={() => {}} testID="c" />);
    expect(StyleSheet.flatten(screen.getByTestId('c').props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('selected: the skin accent as background and its text colour; not selected: the card colour', () => {
    render(
      <>
        <LessonChip label="on" selected onPress={() => {}} testID="on" />
        <LessonChip label="off" selected={false} onPress={() => {}} testID="off" />
      </>,
    );
    const on = StyleSheet.flatten(screen.getByTestId('on').props.style);
    const off = StyleSheet.flatten(screen.getByTestId('off').props.style);
    expect(on.backgroundColor).toBe(g().a);
    expect(StyleSheet.flatten(screen.getByText('on').props.style).color).toBe(g().onA);
    expect(off.backgroundColor).not.toBe(g().a);
    if (card()) expect(off.backgroundColor).toBe(card());
  });
});

it('Night paints the selected chip pink with dark text', () => {
  mockTheme = 'night-dark';
  render(<LessonChip label="on" selected onPress={() => {}} testID="on" />);
  expect(StyleSheet.flatten(screen.getByTestId('on').props.style).backgroundColor).toBe('#F472B6');
  expect(StyleSheet.flatten(screen.getByText('on').props.style).color).toBe('#1F0A16');
});
