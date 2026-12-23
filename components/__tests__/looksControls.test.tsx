// A control on a white card is seen in each of the four looks: its edge or fill is not the colour of the card,
// and an empty progress bar has a track that shows on the card and on the ground.
let mockSkin = 'edes';
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: `${mockSkin}-${jest.requireActual('@/constants/Skins').SKINS[mockSkin].modes[0]}`, skin: mockSkin, skinMix: null }) }));
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: mockSkin, skin: jest.requireActual('@/constants/Skins').SKINS[mockSkin] }) }));

import { render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { ContinuousBar, SegmentBar } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { SKINS } from '@/constants/Skins';
import { grammarColorsFor } from '@/lib/grammarColors';

const LOOKS = ['night', 'vonal', 'edes', 'radio'] as const;

function seen(style: ViewStyle, ground: string): boolean {
  const edge = !!style.borderWidth && !!style.borderColor && style.borderColor !== ground;
  const fill = !!style.backgroundColor && style.backgroundColor !== 'transparent' && style.backgroundColor !== ground;
  return edge || fill;
}

describe.each(LOOKS)('%s', (look) => {
  const key = `${look}-${SKINS[look].modes[0]}`;
  const g = grammarColorsFor(key as never);
  beforeEach(() => { mockSkin = look; });

  it('the border token, which frames and fills the controls, is not the colour of the card', () => {
    expect(g.border).not.toBe(g.paper);
    expect(Colors[key as keyof typeof Colors].border).not.toBe(g.paper);
  });

  it('an empty continuous bar shows on the card and on the ground', () => {
    const view = render(<ContinuousBar pct={0} testID="bar" />);
    const style = StyleSheet.flatten(view.getByTestId('bar').props.style) as ViewStyle;
    expect(seen(style, g.paper)).toBe(true);
    expect(seen(style, g.bg)).toBe(true);
  });

  it('an empty block of a segment bar shows on the card and on the ground', () => {
    const view = render(<SegmentBar filled={0} testID="bar" />);
    const style = StyleSheet.flatten(view.getByTestId('bar-0').props.style) as ViewStyle;
    expect(seen(style, g.paper)).toBe(true);
    expect(seen(style, g.bg)).toBe(true);
  });
});
