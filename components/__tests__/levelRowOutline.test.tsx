// The active and the done row of the level picker: in Night and Kitchen radio the bar had the colour of the filled row
// (pink on pink, green on green) and could not be seen. There the row stays on paper and its frame, name and bar are coloured.
let mockSkin = 'night';
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: `${mockSkin}-${jest.requireActual('@/constants/Skins').SKINS[mockSkin].modes[0]}`, skin: mockSkin, skinMix: null }) }));
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: mockSkin, skin: jest.requireActual('@/constants/Skins').SKINS[mockSkin] }) }));

import { render } from '@testing-library/react-native';
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import LevelRow from '@/components/LevelRow';
import Colors from '@/constants/Colors';
import { skinColorsFor, SKINS, legibleOn, type SkinId } from '@/constants/Skins';

function draw(look: SkinId, state: { active?: boolean; done?: boolean }) {
  mockSkin = look;
  const mode = SKINS[look].modes[0];
  const colors = Colors[`${look}-${mode}` as keyof typeof Colors] as (typeof Colors)['light'];
  const view = render(<LevelRow level="A1" label="Beginner" introduced={317} total={512} active={!!state.active} done={!!state.done} colors={colors} onPress={() => {}} />);
  const box = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style) as ViewStyle;
  return {
    view,
    colors,
    skin: skinColorsFor(SKINS[look], mode),
    row: box('level-row-A1'),
    fill: box('level-row-bar-A1-fill'),
    title: StyleSheet.flatten(view.getByText(/Beginner/).props.style) as TextStyle,
  };
}

describe.each(['night', 'radio', 'verseny', 'nepi'] as const)('%s', (look) => {
  it('the active row: paper, with the accent on the frame, the name and the bar', () => {
    const { view, skin, row, fill, title } = draw(look, { active: true });
    expect(row.backgroundColor).toBe(skin.paper);
    expect([row.borderColor, title.color, fill.backgroundColor]).toEqual([skin.a, legibleOn(skin.a, skin.paper), skin.a]);
    expect(view.queryByTestId('level-row-bar-A1-fill-gradient')).toBeNull();
  });

  it('the done row: paper, with green on the frame, the name and the bar, also when it is the active one', () => {
    for (const active of [false, true]) {
      const { view, colors, skin, row, fill, title } = draw(look, { active, done: true });
      const green = look === 'night' ? colors.successFill : colors.success;
      expect(row.backgroundColor).toBe(skin.paper);
      expect([row.borderColor, title.color, fill.backgroundColor]).toEqual([green, green, green]);
      view.unmount();
    }
  });

  it('any other row keeps the frame and the bar of the look', () => {
    const { colors, row, fill } = draw(look, {});
    expect(row.borderColor).toBe(colors.border);
    expect(fill.backgroundColor).toBe(SKINS[look].colors[SKINS[look].modes[0]]!.extra!.progressFill);
  });
});

it.each(['vonal', 'edes'] as const)('%s keeps its filled rows', (look) => {
  const active = draw(look, { active: true });
  expect(active.row.backgroundColor).toBe(active.skin.a);
  active.view.unmount();
  const done = draw(look, { done: true });
  expect(done.row.backgroundColor).toBe(done.colors.successFill);
});
