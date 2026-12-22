// A highlighted word ending, a marked table cell or a bold word still stands out in One line and Sweet,
// whose fonts have one weight, and in Kitchen radio, whose bold is a file of its own.
let mockSkin = 'vonal';
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: mockSkin, skin: jest.requireActual('@/constants/Skins').SKINS[mockSkin] }) }));

import { render } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import { Text } from '@/components/KText';
import { SKINS } from '@/constants/Skins';

function draw(skin: string, inner: TextStyle) {
  mockSkin = skin;
  const view = render(
    <Text testID="outer">
      habl<Text testID="inner" style={inner}>amos</Text>
    </Text>,
  );
  return (id: string) => (StyleSheet.flatten(view.getByTestId(id).props.style) ?? {}) as TextStyle;
}

it('One line: a bold part gets the bold face, the plain text keeps the regular one', () => {
  const style = draw('vonal', { fontWeight: '700' });
  expect(style('outer').fontFamily).toBe('Jost');
  expect(style('inner').fontFamily).toBe('Jost-Bold');
  expect(style('inner').fontWeight).toBeUndefined();
});

it('Sweet: a bold part without a colour of its own takes the accent; its own colour stays', () => {
  expect(draw('edes', { fontWeight: '700' })('inner').color).toBe(SKINS.edes.colors.light!.a);
  expect(draw('edes', { fontWeight: '700', color: '#123456' })('inner').color).toBe('#123456');
  expect(draw('edes', {})('inner').color).toBeUndefined();
});

it('Kitchen radio: a bold part, from 600 up, gets the bold face; the plain text keeps the regular one', () => {
  for (const fontWeight of ['600', '700', 'bold'] as const) {
    const style = draw('radio', { fontWeight });
    expect(style('outer').fontFamily).toBe('Bitter');
    expect(style('inner').fontFamily).toBe('Bitter-Bold');
    expect(style('inner').fontWeight).toBeUndefined();
  }
  expect(draw('radio', { fontWeight: '400' })('inner').fontFamily).toBeUndefined();
});

it('an old look is untouched', () => {
  const style = draw('csillampony', { fontWeight: '700' });
  expect(style('inner').color).toBeUndefined();
  expect(style('inner').fontFamily).toBeUndefined();
});
