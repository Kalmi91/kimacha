// Settings keeps every old look: each one can be started from there, and the way back to a new one works.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn() }),
}));

import { useEffect } from 'react';
import { fireEvent, render, within } from '@testing-library/react-native';

import { SKINS, SKIN_IDS, ONBOARDING_SKINS, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import ThemesScreen from '../themes';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);
const flush = makeFlush(6);

let ctx: ReturnType<typeof useTheme>;
function Probe() {
  const value = useTheme();
  useEffect(() => {
    ctx = value;
  });
  return null;
}

const OLD: SkinId[] = SKIN_IDS.filter((id) => !ONBOARDING_SKINS.includes(id));

describe('Themes screen: old and new looks', () => {
  beforeEach(async () => {
    await getDb().setGrammarPalette('brand');
    await getDb().setSkin('night');
  });

  async function mount() {
    const view = render(
      <ThemeProvider>
        <Probe />
        <ThemesScreen />
      </ThemeProvider>,
    );
    await flush();
    return view;
  }

  it('the five new looks come first, under "New looks"', async () => {
    const view = await mount();
    const first = view.getAllByTestId(/^themes-group-/)[0];
    expect(first.props.testID).toBe('themes-group-looks');
    expect(within(first).getByText('New looks')).toBeTruthy();
    expect(within(first).getAllByTestId(/^theme-tile-/).map((n) => n.props.testID)).toEqual(['theme-tile-night', 'theme-tile-vonal', 'theme-tile-edes', 'theme-tile-radio', 'theme-tile-verseny', 'theme-tile-nepi']);
    view.unmount();
  });

  it('every old look is offered and can be started, then a new one again', async () => {
    const view = await mount();
    expect(OLD).toHaveLength(24);
    for (const id of OLD) {
      fireEvent.press(view.getByTestId(`theme-tile-${id}`));
      await flush();
      expect(ctx.skin).toBe(id);
      expect(SKINS[id].look).toBeUndefined();
    }
    fireEvent.press(view.getByTestId('theme-tile-edes'));
    await flush();
    expect(ctx.skin).toBe('edes');
    expect(ctx.theme).toBe('edes-light');
    expect(await getDb().getSkin()).toBe('edes');
    view.unmount();
  });
});
