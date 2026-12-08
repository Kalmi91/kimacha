// A long typed sentence stays readable on the type-it card: the field keeps main's own look (font 16, left aligned,
// 12/10 padding) in the editing and the answered state, right and wrong, in both skins. A centred 18 px single line
// scrolled the START of a 35+ character answer out of the green field after the check.
import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import TypedSentenceCard from '../TypedSentenceCard';

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));

const props = {
  sourceSentence: 'I work in a shop with my friend.',
  targetSentence: 'Trabajo en una tienda con mi amigo.',
  speechLocale: 'es-MX',
};

describe.each([
  ['classic', 'light'],
  ['brutal', 'brand-light'],
])('typed sentence card, long answer, %s skin', (_skin, theme) => {
  beforeEach(() => {
    mockTheme = theme;
  });

  const fit = (style: unknown) => {
    const f = StyleSheet.flatten(style as never) as { fontSize?: number; textAlign?: string; paddingHorizontal?: number; padding?: number };
    expect(f.fontSize).toBe(16);
    expect(f.textAlign === undefined || f.textAlign === 'left').toBe(true);
    expect(f.paddingHorizontal ?? f.padding).toBe(12);
  };

  it('editing, answered right and answered wrong all keep the left-aligned 16 px field', () => {
    const right = render(<TypedSentenceCard {...props} onResult={jest.fn()} />);
    const field = () => right.getByPlaceholderText('Type the sentence');
    fit(field().props.style);
    fireEvent.changeText(field(), 'Trabajo en una tienda con mi amigo.');
    fit(field().props.style);
    fireEvent.press(right.getByText('✓ Check'));
    fit(field().props.style);

    const wrong = render(<TypedSentenceCard {...props} onResult={jest.fn()} />);
    fireEvent.changeText(wrong.getByPlaceholderText('Type the sentence'), 'Trabajo en una tienda con mi amiga y mi perro.');
    fireEvent.press(wrong.getByText('✓ Check'));
    fit(wrong.getByPlaceholderText('Type the sentence').props.style);
  });
});
