// T1: the one option tile in the three skins (brutal, classic, Night): the four states, the check / cross mark, the
// accessibility state, the disabled guard, the letter and the hint.

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as RN from 'react-native';

import OptionTile, { type OptionTileState } from '@/components/OptionTile';
import type { SkinId } from '@/constants/Skins';
import Colors from '@/constants/Colors';
import { getDb } from '@/lib/database';
import { useGrammarColors } from '@/lib/grammarColors';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

async function renderWithSkin(skin: SkinId, ui: React.ReactElement) {
  await getDb().setSkin(skin);
  render(<ThemeProvider>{ui}</ThemeProvider>);
  await flush();
}

const SKINS: SkinId[] = ['brutal', 'classic', 'night'];

describe('OptionTile', () => {
  let scheme: jest.SpyInstance;
  beforeEach(async () => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    await getDb().setSkin(null);
  });
  afterEach(() => scheme.mockRestore());

  it('brutal skin: right is the success green (not the accent), selected is the skin accent', async () => {
    let seen: { success: string; accent: string; text: string } | null = null;
    function Probe() {
      const { theme } = useTheme();
      const g = useGrammarColors();
      seen = { success: Colors[theme].successFill, accent: g.a, text: Colors[theme].text };
      return null;
    }
    await renderWithSkin(
      'brutal',
      <>
        <Probe />
        <OptionTile testID="right" label="a" state="right" onPress={() => {}} />
        <OptionTile testID="sel" label="a" state="selected" onPress={() => {}} />
      </>
    );
    const front = (id: string) => RN.StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(front('right').backgroundColor).toBe(seen!.success);
    expect(front('right').backgroundColor).not.toBe(seen!.accent);
    expect(front('sel').backgroundColor).toBe(seen!.accent);
  });

  describe.each(SKINS)('%s skin', (skin) => {
    it.each<[OptionTileState, string, boolean]>([
      ['idle', '', false],
      ['selected', '', true],
      ['right', '✓', false],
      ['wrong', '✗', true],
    ])('state %s: mark "%s", selected %s', async (state, mark, selected) => {
      await renderWithSkin(skin, <OptionTile testID="tile" label="gato" state={state} onPress={() => {}} />);
      const tile = screen.getByTestId('tile');
      expect(tile.props.accessibilityState).toMatchObject({ selected, disabled: false });
      const shown = screen.getByText(/gato/).props.children.join('');
      expect(shown).toBe(`${mark ? `${mark} ` : ''}gato`);
    });

    it('fires onPress, and does not fire when disabled', async () => {
      const onPress = jest.fn();
      await renderWithSkin(skin, <OptionTile testID="tile" label="gato" onPress={onPress} />);
      fireEvent.press(screen.getByTestId('tile'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('disabled does not fire onPress and is in the accessibility state', async () => {
      const onPress = jest.fn();
      await renderWithSkin(skin, <OptionTile testID="tile" label="gato" onPress={onPress} disabled />);
      fireEvent.press(screen.getByTestId('tile'));
      expect(onPress).not.toHaveBeenCalled();
      expect(screen.getByTestId('tile').props.accessibilityState).toMatchObject({ disabled: true });
    });

    it('renders the letter and the hint', async () => {
      await renderWithSkin(skin, <OptionTile testID="tile" label="gato" letter="B" hint="el animal" hintTestID="tile-hint" onPress={() => {}} />);
      expect(screen.getByText('B')).toBeTruthy();
      expect(screen.getByTestId('tile-hint')).toHaveTextContent('el animal');
    });

    it('right and wrong differ from idle in colour', async () => {
      await renderWithSkin(
        skin,
        <>
          <OptionTile testID="idle" label="a" onPress={() => {}} />
          <OptionTile testID="right" label="a" state="right" onPress={() => {}} />
          <OptionTile testID="wrong" label="a" state="wrong" onPress={() => {}} />
        </>
      );
      const bg = (id: string) => RN.StyleSheet.flatten(screen.getByTestId(id).props.style)?.backgroundColor;
      expect(bg('right')).not.toBe(bg('idle'));
      expect(bg('wrong')).not.toBe(bg('idle'));
      expect(bg('wrong')).not.toBe(bg('right'));
    });
  });
});
