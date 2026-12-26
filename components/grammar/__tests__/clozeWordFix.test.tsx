// User feedback FB866 (grammar-small-test:A2:pr-cloze-02): where the gaps take set words (por / para, del / el), a wrong word is
// not corrected letter by letter: the typed word is struck through and the right word stands after it in red.

import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import ItemAnswer from '@/components/grammar/ItemAnswer';
import { ClozeDrillItem } from '@/components/grammar/TypedKinds';
import Colors from '@/constants/Colors';
import type { ClozeItem } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));

const porPara = require('@/data/games/grammar/es/por-para.json') as { items: { id: string }[] };
const ITEM = porPara.items.find((i) => i.id === 'pr-cloze-02') as unknown as ClozeItem;
const VERBS: ClozeItem = { ...ITEM, id: 'v1', text: 'Yo ___ en la ciudad y ella ___ aquí.', answers: ['vivo', 'vive'] };

const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

/** The word pairs on the card: the second gap was wrong, the others right. */
function expectWordFix() {
  expect(screen.getByTestId('cloze-fix')).toHaveTextContent('No trabajo hoy por la lluvia. El trabajo es por para el lunes. Hablamos por teléfono.');
  expect(screen.getByTestId('cloze-fix-typed-1')).toHaveTextContent('por');
  expect(style('cloze-fix-typed-1').textDecorationLine).toBe('line-through');
  expect(screen.getByTestId('cloze-fix-right-1')).toHaveTextContent('para');
  expect(style('cloze-fix-right-1').color).toBe(Colors[mockTheme as 'light'].dangerText);
  for (const i of [0, 2]) expect(screen.queryByTestId(`cloze-fix-typed-${i}`)).toBeNull();
  // no letter comparison beside it
  expect(screen.queryByTestId('answer-compare-typed')).toBeNull();
  expect(screen.queryByTestId('answer-compare-correct')).toBeNull();
}

describe.each(['light', 'brand-light'])('a gap that takes a set word (%s)', (theme) => {
  beforeEach(() => {
    mockTheme = theme;
  });

  it('the small test miss card: the typed word struck, the right one in red', () => {
    render(<ItemAnswer item={ITEM} contentLang="en" given="No trabajo hoy por la lluvia. El trabajo es por el lunes. Hablamos por teléfono." />);
    expectWordFix();
    expect(screen.getByTestId('small-test-miss-why')).toBeTruthy();
  });

  it('the lesson drill shows the same', () => {
    render(<ClozeDrillItem item={ITEM} learnedLang="es" contentLang="en" strictAccents={false} onDone={jest.fn()} />);
    ['por', 'por', 'por'].forEach((w, i) => fireEvent.changeText(screen.getByTestId(`cloze-input-${i}`), w));
    fireEvent.press(screen.getByTestId('cloze-check'));
    expectWordFix();
  });

  it('a space the keyboard leaves after the word is not a mistake', () => {
    render(<ItemAnswer item={ITEM} contentLang="en" given="No trabajo hoy por  la lluvia. El trabajo es por  el lunes. Hablamos por  teléfono." />);
    expectWordFix();
  });

  it('a missing accent on a set word is shown the same way when accents count', () => {
    const item: ClozeItem = { ...ITEM, id: 'm1', text: 'Es para ___.', answers: ['mí'] };
    render(<ItemAnswer item={item} contentLang="en" given="Es para mi." strictAccents />);
    expect(screen.getByTestId('cloze-fix-typed-0')).toHaveTextContent('mi');
    expect(screen.getByTestId('cloze-fix-right-0')).toHaveTextContent('mí');
  });

  it('a verb form keeps the letter comparison', () => {
    render(<ItemAnswer item={VERBS} contentLang="en" given="Yo vive en la ciudad y ella vive aquí." />);
    expect(screen.queryByTestId('cloze-fix')).toBeNull();
    expect(screen.getByTestId('answer-compare-typed')).toHaveTextContent('Yo vive en la ciudad y ella vive aquí.');
  });
});
