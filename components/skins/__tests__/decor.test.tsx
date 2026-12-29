// the decorations of the 4 starter themes (deco, szocreal, csillampony, ukiyoe): the slots draw
// the decoration around the base content, with plain View/Text, no SVG and no new native dependency.


import fs from 'fs';
import path from 'path';

import { fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Text } from 'react-native';

import { SKIN_DECOR } from '@/components/skins';
import { RAINBOW } from '@/components/skins/csillampony';
import { SkinBackdrop, SkinCardFrame, SkinHeader, SkinWord } from '@/components/skins/Slots';
import { SKINS, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

const flat = (style: unknown) => RN.StyleSheet.flatten(style as RN.StyleProp<RN.ViewStyle & RN.TextStyle>);

async function mountSkin(skin: SkinId) {
  await getDb().setSkin(skin);
  const view = render(
    <ThemeProvider>
      <SkinBackdrop />
      <SkinHeader>
        <Text>fejlec</Text>
      </SkinHeader>
      <SkinCardFrame>
        <Text>kartya</Text>
      </SkinCardFrame>
      <SkinWord word="casa">
        <Text>casa</Text>
      </SkinWord>
    </ThemeProvider>,
  );
  await flush();
  // the base content always stays around the decoration
  for (const text of ['fejlec', 'kartya', 'casa']) expect(view.getByText(text)).toBeTruthy();
  return view;
}

describe('decor of the 4 starter themes', () => {
  let scheme: jest.SpyInstance;
  beforeEach(async () => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    await getDb().setGrammarPalette('brand');
  });
  afterEach(async () => {
    scheme.mockRestore();
    await getDb().setSkin(null);
  });

  it('the registry fills the 4 themes, each has at least one slot', () => {
    for (const id of ['deco', 'szocreal', 'csillampony', 'ukiyoe'] as const) {
      const decor = SKIN_DECOR[id];
      expect(decor).toBeDefined();
      expect(Object.keys(decor ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('deco: double border (outer + 4 px gap + inner 1 px a), sunburst fan, diamond divider', async () => {
    const view = await mountSkin('deco');
    const a = SKINS.deco.colors.light?.a;
    expect(view.getByTestId('skin-deco-frame')).toBeTruthy();
    expect(flat(view.getByTestId('decor-deco-inner').props.style)).toMatchObject({
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
      borderWidth: 1,
      borderColor: a,
    });
    expect(view.getAllByTestId('decor-deco-rays-ray')).toHaveLength(9);
    expect(view.getByTestId('decor-deco-divider')).toBeTruthy();
    view.unmount();
  });

  it('szocreal: inner 3 px b border under the 4 px ink border, rising sun, Shock Worker badge, Daily plan bar', async () => {
    const view = await mountSkin('szocreal');
    expect(flat(view.getByTestId('decor-szocreal-inner').props.style)).toMatchObject({
      top: 7,
      borderWidth: 3,
      borderColor: SKINS.szocreal.colors.light?.b,
    });
    expect(view.getByTestId('decor-szocreal-sun')).toBeTruthy();
    expect(view.getAllByTestId('decor-szocreal-rays-ray')).toHaveLength(9);
    expect(view.getByText('★ Shock worker')).toBeTruthy();
    expect(view.getByTestId('skin-szocreal-plan-label').props.children.join('')).toBe('Daily plan 0%');
    expect(flat(view.getByTestId('skin-szocreal-plan-fill').props.style).width).toBe('0%');
    view.unmount();
  });

  it('szocreal at night: a crescent moon and stars instead of the sun, the frame in the night gold', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('szocreal');
    const night = SKINS.szocreal.colors.dark;
    expect(night).toBeDefined();
    expect(view.queryByTestId('decor-szocreal-sun')).toBeNull();
    expect(view.getByTestId('decor-szocreal-moon')).toBeTruthy();
    expect(view.getAllByTestId('decor-szocreal-stars-ray')).toHaveLength(7);
    expect(flat(view.getByTestId('decor-szocreal-inner').props.style).borderColor).toBe(night?.b);
    view.unmount();
  });

  it("szocreal: the Daily plan computes from today's minutes, the label goes above 100% too, the bar stops at 100%", async () => {
    await getDb().setWeeklyGoalMinutes(60);
    for (let i = 0; i < 9; i++) await getDb().addUsageMinute();
    const view = await mountSkin('szocreal');
    expect(view.getByTestId('skin-szocreal-plan-label').props.children.join('')).toBe('Daily plan 105%');
    expect(flat(view.getByTestId('skin-szocreal-plan-fill').props.style).width).toBe('100%');
    view.unmount();
  });

  it('csillampony: 6-band rainbow with the spec colors, glitter dots, horse icon in the header', async () => {
    const view = await mountSkin('csillampony');
    const bands = view.getAllByTestId('decor-csillampony-band');
    expect(bands.map((b) => flat(b.props.style).borderColor)).toEqual(RAINBOW);
    expect(RAINBOW).toEqual(['#FF6EC7', '#FFB347', '#FFE066', '#7BE0AD', '#7FB8FF', '#C9A7FF']);
    // the outer band is the largest semicircle
    const widths = bands.map((b) => flat(b.props.style).width as number);
    expect([...widths].sort((x, y) => y - x)).toEqual(widths);
    expect(view.getByTestId('decor-csillampony-sparkles')).toBeTruthy();
    expect(view.getByText('🐴')).toBeTruthy();
    view.unmount();
  });

  it('csillampony at night: the moon, more stars and the glow; none of them by day', async () => {
    const day = await mountSkin('csillampony');
    expect(day.queryByTestId('decor-csillampony-moon')).toBeNull();
    expect(day.queryByTestId('decor-csillampony-glow')).toBeNull();
    const dayStars = day.getAllByText('✦').length;
    day.unmount();
    scheme.mockReturnValue('dark');
    const night = await mountSkin('csillampony');
    expect(night.getByTestId('decor-csillampony-moon')).toBeTruthy();
    expect(night.getAllByTestId('decor-csillampony-glow').length).toBeGreaterThan(0);
    expect(night.getAllByText('✦').length).toBeGreaterThan(dayStars);
    expect(night.getAllByTestId('decor-csillampony-band').map((b) => flat(b.props.style).borderColor)).toEqual(RAINBOW);
    night.unmount();
  });

  it('ukiyoe: two rows of semicircle waves at the card bottom, red seal (語) top right', async () => {
    const view = await mountSkin('ukiyoe');
    const discs = view.getAllByTestId('decor-ukiyoe-disc');
    expect(discs).toHaveLength(40);
    expect(flat(discs[discs.length - 1].props.style).backgroundColor).toBe(SKINS.ukiyoe.colors.light?.extra?.wave);
    expect(view.getByText('語')).toBeTruthy();
    expect(flat(view.getByTestId('decor-ukiyoe-seal').props.style)).toMatchObject({
      backgroundColor: SKINS.ukiyoe.colors.light?.extra?.seal,
    });
    view.unmount();
  });

  it('ukiyoe: a tap on the seal explains the sign, a tap outside closes it', async () => {
    const view = await mountSkin('ukiyoe');
    expect(view.queryByText(t().skins.ukiyoeSealNote)).toBeNull();
    fireEvent.press(view.getByTestId('decor-ukiyoe-seal'));
    expect(view.getByText(t().skins.ukiyoeSealMeaning)).toBeTruthy();
    expect(view.getByText(t().skins.ukiyoeSealNote)).toBeTruthy();
    fireEvent.press(view.getByTestId('decor-ukiyoe-seal-overlay'));
    expect(view.queryByText(t().skins.ukiyoeSealNote)).toBeNull();
    view.unmount();
  });

  it("in dark mode it uses the theme's own decor colors (ukiyoe wave + seal)", async () => {
    await getDb().setSkin('ukiyoe');
    scheme.mockReturnValue('dark');
    const view = render(
      <ThemeProvider>
        <SkinCardFrame>
          <Text>kartya</Text>
        </SkinCardFrame>
      </ThemeProvider>,
    );
    await flush();
    const discs = view.getAllByTestId('decor-ukiyoe-disc');
    expect(flat(discs[0].props.style).backgroundColor).toBe(SKINS.ukiyoe.colors.dark?.extra?.wave);
    expect(flat(view.getByTestId('decor-ukiyoe-seal').props.style).backgroundColor).toBe(SKINS.ukiyoe.colors.dark?.extra?.seal);
    view.unmount();
  });

  it('the decor files use only View / Text: no SVG, expo-image or other native dependency', () => {
    const dir = path.join(__dirname, '..');
    for (const file of ['parts.tsx', 'deco.tsx', 'szocreal.tsx', 'csillampony.tsx', 'ukiyoe.tsx']) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(src).not.toMatch(/react-native-svg|expo-image|expo-linear-gradient|lottie/);
    }
  });
});
