// the decorations and custom layouts of the loteria, senior, konnyu, retro95, y2k, kawaii, gamer, botanikus and zen themes:
// the slots draw the decoration around the base content, the button variants
// (senior stacked, retro95 3D + underlined first letter, zen text only) through BrutalButton / BrutalBox.


import fs from 'fs';
import path from 'path';

import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import * as RN from 'react-native';
import { Text } from 'react-native';

import { BrutalBox, BrutalButton } from '@/components/grammar/Brutal';
import DockedAction from '@/components/learn/DockedAction';
import PcicRevealedAnswer from '@/components/learn/PcicRevealedAnswer';
import { SKIN_DECOR } from '@/components/skins';
import { PAPEL_PICADO, loteriaNumber } from '@/components/skins/loteria';
import { SkinBackdrop, SkinCardFrame, SkinHeader, SkinSpeakLabel, SkinWord } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { SKINS, type SkinId } from '@/constants/Skins';
import type { PcicItem } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.setTimeout(30000);

const flush = makeFlush(6);

const flat = (style: unknown) => RN.StyleSheet.flatten(style as RN.StyleProp<RN.ViewStyle & RN.TextStyle>);

async function mountUi(skin: SkinId, ui: ReactElement) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{ui}</ThemeProvider>);
  await flush();
  return view;
}

// The four slots side by side (as in decor.test.tsx), the base content stays around the decoration.
async function mountSkin(skin: SkinId, lang?: string) {
  const view = await mountUi(
    skin,
    <>
      <SkinBackdrop />
      <SkinHeader>
        <Text>fejlec</Text>
      </SkinHeader>
      <SkinCardFrame>
        <Text>kartya</Text>
      </SkinCardFrame>
      <SkinWord word="casa" lang={lang}>
        <Text>casa</Text>
      </SkinWord>
    </>,
  );
  expect(view.getByText('fejlec')).toBeTruthy();
  expect(view.getByText('kartya')).toBeTruthy();
  return view;
}

// The PCIC revealed-state block (Knew it / Didn't know button row) with minimal content.
async function mountGrades(skin: SkinId) {
  const item = { id: 'x-1', es: 'casa', en: 'house', kind: 'word', section: 's', order: 1 } as PcicItem;
  const card: Sm2Card = {
    itemId: 'x-1', state: 'learning', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0,
    due: '', lastReview: null, introducedAt: null,
  };
  return mountUi(
    skin,
    <PcicRevealedAnswer
      colors={Colors.light}
      s={t()}
      typedAnswer="casa"
      grade={{ match: 'exact', best: 'casa' }}
      nextGrade="good"
      current={card}
      currentItem={item}
      today="2026-10-01"
      target="es"
      onGrade={() => {}}
    />,
  );
}

const E1: SkinId[] = ['loteria', 'senior', 'konnyu', 'retro95', 'y2k', 'kawaii', 'gamer', 'botanikus', 'zen'];

describe('decor of the 9 E1 themes', () => {
  let scheme: jest.SpyInstance;
  beforeEach(async () => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    await getDb().setGrammarPalette('brand');
  });
  afterEach(async () => {
    scheme.mockRestore();
    await getDb().setSkin(null);
  });

  it('the registry fills the 9 themes, each has at least one slot or button variant', () => {
    for (const id of E1) {
      const decor = SKIN_DECOR[id];
      expect(decor).toBeDefined();
      expect(Object.keys(decor ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('loteria: papel picado banner row with the spec colors, red number on the card, the word above a line', async () => {
    const view = await mountSkin('loteria');
    expect(view.getByTestId('decor-loteria-flags')).toBeTruthy();
    expect(PAPEL_PICADO).toEqual(['#E4007C', '#FF8200', '#00A651', '#0072CE', '#FFD100']);
    expect(flat(view.getByTestId('decor-loteria-number').props.style).backgroundColor).toBe(SKINS.loteria.colors.light?.a);
    expect(view.getByTestId('decor-loteria-line')).toBeTruthy();
    expect(view.getByTestId('skin-loteria-frame')).toBeTruthy();
    view.unmount();
  });

  it('loteria: at night glowing flags with a bulb between each two, by day no bulbs', async () => {
    const day = await mountSkin('loteria');
    expect(day.queryAllByTestId('decor-loteria-bulb')).toHaveLength(0);
    day.unmount();
    scheme.mockReturnValue('dark');
    const night = await mountSkin('loteria');
    const dark = SKINS.loteria.colors.dark!;
    expect(night.getAllByTestId('decor-loteria-bulb')).toHaveLength(7);
    expect(flat(night.getAllByTestId('decor-loteria-bulb')[0].props.style).backgroundColor).toBe(dark.extra!.bulb);
    expect(flat(night.getByTestId('decor-loteria-number').props.style).backgroundColor).toBe(dark.a);
    night.unmount();
  });

  it('loteria: the card number is computed from the word (1-54), the card and the word share it through context', async () => {
    const view = await mountUi(
      'loteria',
      <SkinCardFrame>
        <SkinWord word="casa">
          <Text>casa</Text>
        </SkinWord>
      </SkinCardFrame>,
    );
    const n = loteriaNumber('casa');
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(54);
    expect(loteriaNumber('casa')).toBe(n);
    expect(view.getByTestId('decor-loteria-number').findByType(RN.Text).props.children).toBe(n);
    view.unmount();
  });

  it('senior: push buttons full width, min. 48 tall, with an icon; "Read aloud" next to the sound button', async () => {
    const view = await mountUi(
      'senior',
      <>
        <BrutalButton testID="btn" label="Check" icon="✓" onPress={() => {}} />
        <SkinSpeakLabel />
      </>,
    );
    expect(flat(view.getByTestId('btn').props.style)).toMatchObject({ minHeight: 48 });
    expect(view.getByText('✓  Check')).toBeTruthy();
    expect(view.getByTestId('skin-speak-label').props.children).toBe('Read aloud');
    view.unmount();
  });

  it('senior: if the label already contains the icon (the docked "✓ Check"), no double check mark', async () => {
    const view = await mountUi('senior', <BrutalButton testID="btn" label="✓ Check" icon="✓" onPress={() => {}} />);
    expect(view.getByText('✓ Check')).toBeTruthy();
    expect(view.queryByText('✓  ✓ Check')).toBeNull();
    view.unmount();
  });

  it('retro95: the docked Check bar is a-colored per the spec (dark blue, white text); on Neo-brutalist ink stays', async () => {
    const ui = <DockedAction label="✓ Check" tone="check" bottom={0} colors={Colors.light} onPress={() => {}} />;
    const retro = await mountUi('retro95', ui);
    const c = SKINS.retro95.colors.light!;
    expect(flat(retro.getByTestId('learn-docked-action').props.style).backgroundColor).toBe(c.a);
    expect(flat(retro.getByText('✓ Check').props.style).color).toBe(c.onA);
    retro.unmount();
    const brutal = await mountUi('brutal', ui);
    expect(flat(brutal.getByTestId('learn-docked-action').props.style).backgroundColor).not.toBe(c.a);
    brutal.unmount();
  });

  it('senior: the Neo-brutalist theme button is unchanged (no icon, no min. 48), no sound label', async () => {
    const view = await mountUi(
      'brutal',
      <>
        <BrutalButton testID="btn" label="Check" icon="✓" onPress={() => {}} />
        <SkinSpeakLabel />
      </>,
    );
    expect(flat(view.getByTestId('btn').props.style).minHeight).toBe(44);
    expect(view.getByText('Check')).toBeTruthy();
    expect(view.queryByTestId('skin-speak-label')).toBeNull();
    view.unmount();
  });

  it('konnyu: on a Spanish word the syllables alternate in a / b color, below it the "ca – rro" row', async () => {
    const view = await mountUi(
      'konnyu',
      <SkinWord word="carro" lang="es">
        <Text>carro</Text>
      </SkinWord>,
    );
    const syllables = view.getAllByTestId('skin-konnyu-syllable');
    expect(syllables.map((s) => s.props.children)).toEqual(['ca', 'rro']);
    const { a, b } = SKINS.konnyu.colors.light!;
    expect(syllables.map((s) => flat(s.props.style).color)).toEqual([a, b]);
    expect(view.getByTestId('skin-konnyu-syllables').props.children).toBe('ca – rro');
    view.unmount();
  });

  it('konnyu: on a non-Spanish word (en, or no language) the base word stays', async () => {
    for (const lang of ['en', undefined]) {
      const view = await mountSkin('konnyu', lang);
      expect(view.getByText('casa')).toBeTruthy();
      expect(view.queryByTestId('skin-konnyu-syllables')).toBeNull();
      view.unmount();
    }
  });

  it('konnyu: in a phrase every Spanish word is syllabified, the syllable coloring is continuous', async () => {
    const view = await mountUi(
      'konnyu',
      <SkinWord word="el carro" lang="es">
        <Text>el carro</Text>
      </SkinWord>,
    );
    expect(view.getAllByTestId('skin-konnyu-syllable').map((s) => s.props.children)).toEqual(['el', 'ca', 'rro']);
    expect(view.getByTestId('skin-konnyu-syllables').props.children).toBe('el   ca – rro');
    view.unmount();
  });

  it('retro95: "kimacha.exe" title bar with an x button, 3D bevel on the box, first letter of the button underlined', async () => {
    const view = await mountUi(
      'retro95',
      <>
        <SkinHeader>
          <Text>fejlec</Text>
        </SkinHeader>
        <BrutalBox testID="box">
          <Text>kartya</Text>
        </BrutalBox>
        <BrutalButton label="Check" onPress={() => {}} />
      </>,
    );
    expect(view.getByText('kimacha.exe')).toBeTruthy();
    expect(view.getByText('fejlec')).toBeTruthy();
    const c = SKINS.retro95.colors.light!;
    expect(flat(view.getByTestId('decor-retro95-titlebar').props.style).backgroundColor).toBe(c.a);
    expect(view.getByTestId('decor-retro95-close')).toBeTruthy();
    expect(flat(view.getByTestId('box').props.style)).toMatchObject({
      borderTopColor: c.extra?.bevelLight,
      borderLeftColor: c.extra?.bevelLight,
      borderBottomColor: c.extra?.bevelDark,
      borderRightColor: c.extra?.bevelDark,
      borderWidth: 2,
    });
    expect(flat(view.getByText('C').props.style)).toMatchObject({ textDecorationLine: 'underline' });
    expect(view.getByText('Check')).toBeTruthy();
    view.unmount();
  });

  it('retro95 at night: the title bar stays navy with white text, though a is a light blue', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountUi(
      'retro95',
      <SkinHeader>
        <Text>fejlec</Text>
      </SkinHeader>,
    );
    const { a } = SKINS.retro95.colors.light!;
    expect(flat(view.getByTestId('decor-retro95-titlebar').props.style).backgroundColor).toBe(a);
    expect(flat(view.getByText('kimacha.exe').props.style).color).toBe('#FFFFFF');
    expect(flat(view.getByTestId('decor-retro95-close').props.style).backgroundColor).toBe(SKINS.retro95.colors.dark!.paper);
    view.unmount();
  });

  it('y2k: +8° "new word" sticker, stars, no streak chip', async () => {
    await getDb().updateStreak();
    const view = await mountSkin('y2k');
    const sticker = view.getByTestId('decor-y2k-sticker');
    expect(flat(sticker.props.style).transform).toEqual([{ rotate: '8deg' }]);
    expect(flat(sticker.props.style).backgroundColor).toBe(SKINS.y2k.colors.light?.extra?.sticker);
    expect(view.getByText('new word')).toBeTruthy();
    expect(view.getAllByTestId('decor-y2k-star').length).toBeGreaterThanOrEqual(3);
    expect(view.queryByTestId('skin-y2k-streak')).toBeNull();
    expect(view.queryByText('🔥 1')).toBeNull();
    view.unmount();
  });

  it('y2k at night: dark text on the pink sticker, lime stars', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('y2k');
    const night = SKINS.y2k.colors.dark;
    expect(flat(view.getByTestId('decor-y2k-sticker').props.style).backgroundColor).toBe(night?.extra?.sticker);
    expect(flat(view.getByText('new word').props.style).color).toBe(night?.bg);
    expect(flat(view.getAllByText('✦')[0].props.style).color).toBe(night?.extra?.star);
    view.unmount();
  });

  it("kawaii: smiling face above the word, heart in the header, with the theme's pink icon color", async () => {
    const view = await mountSkin('kawaii');
    const icon = SKINS.kawaii.colors.light?.extra?.icon;
    expect(flat(view.getByTestId('decor-kawaii-face').props.style).borderColor).toBe(icon);
    expect(view.getByTestId('decor-kawaii-heart')).toBeTruthy();
    expect(flat(view.getByText('♥').props.style).color).toBe(icon);
    expect(view.queryByTestId('decor-kawaii-zz')).toBeNull();
    view.unmount();
  });

  it('kawaii: in dark mode the face sleeps ("z z") in the dark icon color', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('kawaii');
    const icon = SKINS.kawaii.colors.dark?.extra?.icon;
    expect(flat(view.getByTestId('decor-kawaii-face').props.style).borderColor).toBe(icon);
    expect(view.getByTestId('decor-kawaii-zz')).toBeTruthy();
    view.unmount();
  });

  it('gamer: XP bar "LVL n" from the real minutes, no combo, "+15 XP" on the card', async () => {
    for (let i = 0; i < 4; i++) await getDb().addUsageMinute();
    const view = await mountSkin('gamer');
    expect(view.getByTestId('skin-gamer-level').props.children.join('')).toBe('LVL 1');
    expect(flat(view.getByTestId('skin-gamer-xp-fill').props.style).width).toBe('40%');
    expect(view.queryByTestId('skin-gamer-combo')).toBeNull();
    expect(view.getByText('+15 XP')).toBeTruthy();
    view.unmount();
  });

  it('botanikus: leaf in the header, plant in the card corner (in light and dark mode too)', async () => {
    for (const mode of ['light', 'dark'] as const) {
      scheme.mockReturnValue(mode);
      const view = await mountSkin('botanikus');
      expect(view.getByTestId('decor-botanikus-leaf')).toBeTruthy();
      expect(view.getByTestId('decor-botanikus-plant')).toBeTruthy();
      view.unmount();
    }
  });

  it('zen: red dot above the word (dot color), short line below it; in dark mode the dark dot color', async () => {
    const view = await mountSkin('zen');
    expect(flat(view.getByTestId('decor-zen-dot').props.style).backgroundColor).toBe(SKINS.zen.colors.light?.extra?.dot);
    expect(view.getByTestId('decor-zen-line')).toBeTruthy();
    view.unmount();
    scheme.mockReturnValue('dark');
    const dark = await mountSkin('zen');
    expect(flat(dark.getByTestId('decor-zen-dot').props.style).backgroundColor).toBe(SKINS.zen.colors.dark?.extra?.dot);
    dark.unmount();
  });

  it('zen: the buttons are text only (transparent, no border, ink text), the "Knew it" (the fill) underlined', async () => {
    const view = await mountUi(
      'zen',
      <>
        <BrutalButton testID="know" fill="a" label="I know" onPress={() => {}} />
        <BrutalButton testID="check" label="Check" onPress={() => {}} />
      </>,
    );
    const ink = SKINS.zen.colors.light?.ink;
    expect(flat(view.getByTestId('know').props.style)).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0 });
    expect(flat(view.getByText('I know').props.style)).toMatchObject({ color: ink, textDecorationLine: 'underline' });
    expect(flat(view.getByText('Check').props.style)).toMatchObject({ color: ink });
    expect(flat(view.getByText('Check').props.style).textDecorationLine).toBeUndefined();
    view.unmount();
  });

  it('senior: the Knew it / Didn\'t know buttons one under the other, with an icon, min. 48 tall; "Read aloud" under the sound button', async () => {
    const view = await mountGrades('senior');
    expect(view.getByText(`✓  ${t().pcic.good}`)).toBeTruthy();
    expect(view.getByText(`✗  ${t().pcic.again}`)).toBeTruthy();
    for (const gr of ['good', 'again']) {
      expect(flat(view.getByTestId(`pcic-grade-${gr}`).props.style)).toMatchObject({ minHeight: 48 });
    }
    // the row is a column: the two buttons' parent has column direction
    expect(flat(view.getByTestId('pcic-grades').props.style).flexDirection).toBe('column');
    expect(view.getAllByTestId('skin-speak-label').length).toBeGreaterThanOrEqual(1);
    view.unmount();
  });

  it('zen: the Knew it button text underlined, the buttons transparent; the Neo-brutalist row unchanged (in a row, no icon)', async () => {
    const zen = await mountGrades('zen');
    expect(flat(zen.getByText(t().pcic.good).props.style)).toMatchObject({ textDecorationLine: 'underline' });
    expect(flat(zen.getByText(t().pcic.again).props.style).textDecorationLine).toBeUndefined();
    expect(flat(zen.getByTestId('pcic-grade-good').props.style)).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0 });
    zen.unmount();

    const brutal = await mountGrades('brutal');
    expect(brutal.getByText(t().pcic.good)).toBeTruthy();
    expect(brutal.queryByTestId('skin-speak-label')).toBeNull();
    expect(flat(brutal.getByTestId('pcic-grade-good').props.style).minHeight).toBeUndefined();
    expect(flat(brutal.getByTestId('pcic-grades').props.style).flexDirection).toBe('row');
    brutal.unmount();
  });

  it('the new decor files use only View / Text: no SVG, expo-image or other native dependency', () => {
    const dir = path.join(__dirname, '..');
    for (const file of ['loteria.tsx', 'senior.tsx', 'konnyu.tsx', 'retro95.tsx', 'y2k.tsx', 'kawaii.tsx', 'gamer.tsx', 'botanikus.tsx', 'zen.tsx']) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(src).not.toMatch(/react-native-svg|expo-image|expo-linear-gradient|lottie/);
    }
  });
});
