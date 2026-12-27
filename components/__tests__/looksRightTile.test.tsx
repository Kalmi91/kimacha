// The right-answer tile has the colours of the "Correct" label: in Night the same pink-cyan gradient and text colour,
// in the other looks the same fill and text colour. An old look keeps its own.
let mockSkin = 'night';
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: `${mockSkin}-${jest.requireActual('@/constants/Skins').SKINS[mockSkin].modes[0]}`, skin: mockSkin, skinMix: null }) }));
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: mockSkin, skin: jest.requireActual('@/constants/Skins').SKINS[mockSkin] }) }));

import { render, within } from '@testing-library/react-native';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import OptionTile from '@/components/OptionTile';
import ResultBadge from '@/components/ResultBadge';
import { SKINS } from '@/constants/Skins';

function draw(look: string) {
  mockSkin = look;
  const view = render(
    <>
      <ResultBadge correct label="Correct" testID="label" />
      <OptionTile testID="tile" label="vivimos" state="right" onPress={() => {}} />
    </>,
  );
  const box = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style) as ViewStyle;
  const ink = (text: RegExp) => (StyleSheet.flatten(view.getByText(text).props.style) as TextStyle).color;
  return { view, box, ink };
}

it('Night: the tile is the gradient of the label, with its text colour', () => {
  const { view, box, ink } = draw('night');
  const { progressFill, onA } = { progressFill: SKINS.night.colors.dark!.extra!.progressFill, onA: SKINS.night.colors.dark!.onA };
  expect(within(view.getByTestId('tile')).getByTestId('right-fill-gradient')).toBeTruthy();
  expect(within(view.getByTestId('label')).getByTestId('result-badge-gradient')).toBeTruthy();
  expect(box('tile').backgroundColor).toBe(progressFill);
  expect(box('label').backgroundColor).toBe(progressFill);
  expect(ink(/vivimos/)).toBe(onA);
  expect(ink(/^Correct$/)).toBe(onA);
});

it.each(['vonal', 'edes', 'radio', 'verseny', 'nepi'])('%s: the tile and the label have one fill and one text colour', (look) => {
  const { view, box, ink } = draw(look);
  expect(view.queryByTestId('right-fill-gradient')).toBeNull();
  expect(box('tile').backgroundColor).toBe(box('label').backgroundColor);
  expect(ink(/vivimos/)).toBe(ink(/^Correct$/));
});

it('an old look has no gradient on the tile', () => {
  const { view } = draw('csillampony');
  expect(view.queryByTestId('right-fill-gradient')).toBeNull();
});
