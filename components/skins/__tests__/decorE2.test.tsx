// the decoration of the diszlexia, plakat, bauhaus, popart, szecesszio, kalocsai, memphis, kodex and
// graffiti themes: the slots draw the decoration around the base content (testIDs: decor- = pure decoration,
// skin- = an element wrapping content / showing real data), plain View/Text, no SVG.


import { contrastRatio } from '@/lib/contrast';
import fs from 'fs';
import path from 'path';

import { render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Text } from 'react-native';

import { BrutalBox } from '@/components/grammar/Brutal';
import { SKIN_DECOR } from '@/components/skins';
import { previewTextStyle } from '@/components/skins/previewText';
import { SkinBackdrop, SkinCardFrame, SkinHeader, SkinWord } from '@/components/skins/Slots';
import { Text as KText } from '@/components/KText';
import { SKINS, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

const flat = (style: unknown) => RN.StyleSheet.flatten(style as RN.StyleProp<RN.ViewStyle & RN.TextStyle>);

async function mountSkin(skin: SkinId, extra?: React.ReactNode) {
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
      {extra}
    </ThemeProvider>,
  );
  await flush();
  // the header's and the card's base content always stays around the decoration
  for (const text of ['fejlec', 'kartya']) expect(view.getByText(text)).toBeTruthy();
  return view;
}

const light = (id: SkinId) => SKINS[id].colors.light!;

describe('decor of the 9 E2 themes', () => {
  let scheme: jest.SpyInstance;
  beforeEach(async () => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    await getDb().setGrammarPalette('brand');
  });
  afterEach(async () => {
    scheme.mockRestore();
    await getDb().setSkin(null);
  });

  it('the registry fills the 9 themes, each has at least one slot', () => {
    for (const id of ['diszlexia', 'plakat', 'bauhaus', 'popart', 'szecesszio', 'kalocsai', 'memphis', 'kodex', 'graffiti'] as const) {
      const decor = SKIN_DECOR[id];
      expect(decor).toBeDefined();
      expect(Object.keys(decor ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('diszlexia: yellow reading bar behind the word (the word stays), in dark mode the dark bar color', async () => {
    const view = await mountSkin('diszlexia');
    expect(view.getByText('casa')).toBeTruthy();
    expect(view.getByTestId('skin-diszlexia-word')).toBeTruthy();
    expect(flat(view.getByTestId('decor-diszlexia-band').props.style)).toMatchObject({
      backgroundColor: '#FFF2B0',
      left: 0,
      right: 0,
    });
    view.unmount();

    scheme.mockReturnValue('dark');
    const dark = await mountSkin('diszlexia');
    expect(flat(dark.getByTestId('decor-diszlexia-band').props.style).backgroundColor).toBe('#4A4128');
    dark.unmount();
  });

  it('plakat: -22° red band, black circle, slogan strip with a megaphone, the word at -6°', async () => {
    const view = await mountSkin(
      'plakat',
      <>
        <KText variant="word">szo</KText>
        <KText>torzs</KText>
      </>,
    );
    const c = light('plakat');
    expect(flat(view.getByTestId('decor-plakat-stripe').props.style)).toMatchObject({ transform: [{ rotate: '-22deg' }] });
    // the text of the screen runs over the band and the disc
    for (const id of ['decor-plakat-stripe', 'decor-plakat-disc']) {
      const fill = flat(view.getByTestId(id).props.style).backgroundColor as string;
      expect(fill).not.toBe(c.bg);
      expect(contrastRatio(c.mu, fill)).toBeGreaterThanOrEqual(4.5);
    }
    expect(view.getByText('LEARN, LEARN, LEARN!')).toBeTruthy();
    expect(view.getByText('📣')).toBeTruthy();
    expect(flat(view.getByText('szo').props.style).transform).toEqual([{ rotate: '-6deg' }]);
    expect(flat(view.getByText('torzs').props.style)?.transform).toBeUndefined();
    // the My mix preview rotates the word too, the other themes do not
    expect(previewTextStyle(SKINS.plakat, 'word', 30).transform).toEqual([{ rotate: '-6deg' }]);
    expect(previewTextStyle(SKINS.plakat, 'body', 14).transform).toBeUndefined();
    expect(previewTextStyle(SKINS.bauhaus, 'word', 30).transform).toBeUndefined();
    view.unmount();
  });

  it('plakat at night: a dimmed cream circle, a deeper red band the text stays readable on', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('plakat');
    const c = SKINS.plakat.colors.dark!;
    const band = flat(view.getByTestId('decor-plakat-stripe').props.style).backgroundColor as string;
    expect(band).toBe(c.extra!.stripe);
    for (const text of [c.ink, c.mu]) expect(contrastRatio(text, band)).toBeGreaterThanOrEqual(4.5);
    // The disc is the cream ink, dimmed until the muted text reads on it.
    const disc = flat(view.getByTestId('decor-plakat-disc').props.style).backgroundColor as string;
    expect(disc).not.toBe(c.bg);
    expect(contrastRatio(c.mu, disc)).toBeGreaterThanOrEqual(4.5);
    view.unmount();
  });

  it('plakat: no hammer-and-sickle and red star', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'plakat.tsx'), 'utf8');
    expect(src).not.toMatch(/☭|⚒|🔨|⭐|★|☆|✯|🌟|🚩/);
  });

  it('bauhaus: circle-square-triangle above the header, yellow circle in the corner (cropped), blue bar on the left', async () => {
    const view = await mountSkin('bauhaus');
    const c = light('bauhaus');
    expect(flat(view.getByTestId('decor-bauhaus-circle').props.style).backgroundColor).toBe(c.a);
    expect(flat(view.getByTestId('decor-bauhaus-square').props.style).backgroundColor).toBe(c.b);
    expect(flat(view.getByTestId('decor-bauhaus-triangle').props.style).borderBottomColor).toBe(c.c);
    expect(flat(view.getByTestId('decor-bauhaus-corner').props.style).overflow).toBe('hidden');
    expect(flat(view.getByTestId('decor-bauhaus-sun').props.style)).toMatchObject({ backgroundColor: c.c, borderRadius: 32 });
    expect(flat(view.getByTestId('decor-bauhaus-bar').props.style)).toMatchObject({ backgroundColor: c.b, left: 0, width: 10 });
    view.unmount();

    // at night the three shapes keep their hue in the night set
    scheme.mockReturnValue('dark');
    const dark = await mountSkin('bauhaus');
    const d = SKINS.bauhaus.colors.dark!;
    expect(flat(dark.getByTestId('decor-bauhaus-circle').props.style).backgroundColor).toBe(d.a);
    expect(flat(dark.getByTestId('decor-bauhaus-square').props.style).backgroundColor).toBe(d.b);
    expect(flat(dark.getByTestId('decor-bauhaus-sun').props.style).backgroundColor).toBe(d.c);
    expect(flat(dark.getByTestId('decor-bauhaus-bar').props.style).backgroundColor).toBe(d.b);
    dark.unmount();
  });

  it('popart: at most 150 Ben-Day dots (a, 40%), speech-bubble tail at the bottom-left corner of the card, in dark mode the night colors', async () => {
    const view = await mountSkin('popart');
    const c = light('popart');
    const dots = view.getAllByTestId('decor-popart-dot');
    expect(dots.length).toBeLessThanOrEqual(150);
    expect(dots.length).toBeGreaterThan(100);
    expect(flat(dots[0].props.style)).toMatchObject({ backgroundColor: c.a, opacity: 0.4 });
    expect(flat(view.getByTestId('decor-popart-tail-edge').props.style).borderTopColor).toBe(c.ink);
    expect(flat(view.getByTestId('decor-popart-tail-fill').props.style).borderTopColor).toBe(c.paper);
    expect(flat(view.getByTestId('decor-popart-tail').props.style).left).toBeLessThan(80);
    view.unmount();

    scheme.mockReturnValue('dark');
    const night = await mountSkin('popart');
    const d = SKINS.popart.colors.dark!;
    expect(flat(night.getAllByTestId('decor-popart-dot')[0].props.style).backgroundColor).toBe(d.a);
    expect(flat(night.getByTestId('decor-popart-tail-edge').props.style).borderTopColor).toBe(d.ink);
    expect(flat(night.getByTestId('decor-popart-tail-fill').props.style).borderTopColor).toBe(d.paper);
    night.unmount();
  });

  it('szecesszio: 1 px b outer border with a 3 px gap (arched top), flower above the word and on both sides of the title', async () => {
    const view = await mountSkin('szecesszio');
    const c = light('szecesszio');
    expect(flat(view.getByTestId('decor-szecesszio-outer').props.style)).toMatchObject({
      top: -4,
      left: -4,
      right: -4,
      bottom: -4,
      borderWidth: 1,
      borderColor: c.b,
      borderTopLeftRadius: 74,
      borderTopRightRadius: 74,
      borderBottomRightRadius: 12,
      borderBottomLeftRadius: 12,
    });
    expect(view.getAllByTestId('decor-szecesszio-bloom-petal')).toHaveLength(8);
    // on a non-title header: a flower - line - flower row
    expect(view.getByTestId('decor-szecesszio-ornament')).toBeTruthy();
    expect(view.getAllByTestId('decor-szecesszio-flower')).toHaveLength(2);
    view.unmount();

    // the header is the title itself: a flower on both sides, no row
    await getDb().setSkin('szecesszio');
    const title = render(
      <ThemeProvider>
        <SkinHeader>
          <KText variant="title">Cim</KText>
        </SkinHeader>
      </ThemeProvider>,
    );
    await flush();
    expect(title.getByText('Cim')).toBeTruthy();
    expect(title.queryByTestId('decor-szecesszio-ornament')).toBeNull();
    expect(title.getAllByTestId('decor-szecesszio-flower')).toHaveLength(2);
    title.unmount();
  });

  it('szecesszio at night: the outer border and the petals take the night gold', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('szecesszio');
    const gold = SKINS.szecesszio.colors.dark!.b;
    expect(gold).not.toBe(light('szecesszio').b);
    expect(flat(view.getByTestId('decor-szecesszio-outer').props.style).borderColor).toBe(gold);
    expect(flat(view.getAllByTestId('decor-szecesszio-bloom-petal')[0].props.style).backgroundColor).toBe(gold);
    view.unmount();
  });

  it('kalocsai: five-color flower row, plant icon in the two top corners, the secondary button has a dashed b border', async () => {
    const view = await mountSkin(
      'kalocsai',
      <>
        <BrutalBox testID="secondary" kind="button" fill="paper" />
        <BrutalBox testID="primary" kind="button" fill="a" />
      </>,
    );
    const c = light('kalocsai');
    const flowers = view.getAllByTestId('decor-kalocsai-flower');
    expect(flowers).toHaveLength(5);
    const petalColors = flowers.map((f) => flat(f.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.endsWith('-petal'))[0].props.style).backgroundColor);
    expect(petalColors).toEqual(['#E2231A', '#F28AB2', '#2B6CB0', '#2E8B3A', '#F2B705']);
    expect(view.getByTestId('decor-kalocsai-plant-left')).toBeTruthy();
    expect(flat(view.getByTestId('decor-kalocsai-plant-right').props.style).right).toBe(6);
    expect(flat(view.getByTestId('secondary').props.style)).toMatchObject({ borderStyle: 'dashed', borderColor: c.b });
    expect(flat(view.getByTestId('primary').props.style)).toMatchObject({ borderStyle: 'dashed', borderColor: c.a });
    view.unmount();
  });

  it('kalocsai in dark mode: the flower row and the flower centers use the night thread and cloth colors', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('kalocsai', <BrutalBox testID="secondary" kind="button" fill="paper" />);
    const c = SKINS.kalocsai.colors.dark!;
    const flowers = view.getAllByTestId('decor-kalocsai-flower');
    const petalColors = flowers.map((f) => flat(f.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.endsWith('-petal'))[0].props.style).backgroundColor);
    expect(petalColors).toEqual(Object.values(c.extra!));
    expect(flat(view.getByTestId('secondary').props.style)).toMatchObject({ backgroundColor: c.paper, borderStyle: 'dashed', borderColor: c.b });
    view.unmount();
  });

  it('memphis: zigzag (b), yellow circle, turquoise (c) triangle in the background', async () => {
    const view = await mountSkin('memphis');
    const c = light('memphis');
    const bars = view.getAllByTestId('decor-memphis-zigzag-bar');
    expect(bars).toHaveLength(6);
    expect(bars.every((b) => flat(b.props.style).backgroundColor === c.b)).toBe(true);
    expect(flat(view.getByTestId('decor-memphis-circle').props.style).backgroundColor).toBe('#FFD23F');
    expect(flat(view.getByTestId('decor-memphis-triangle').props.style).borderBottomColor).toBe(c.c);
    view.unmount();
  });

  it('memphis: at night the shapes take the dark colours, the text over them stays readable', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('memphis');
    const c = SKINS.memphis.colors.dark!;
    expect(flat(view.getAllByTestId('decor-memphis-zigzag-bar')[0].props.style).backgroundColor).toBe(c.b);
    expect(flat(view.getByTestId('decor-memphis-circle').props.style).backgroundColor).toBe(c.extra!.circle);
    expect(flat(view.getByTestId('decor-memphis-triangle').props.style).borderBottomColor).toBe(c.extra!.triangle);
    for (const shape of [c.extra!.circle, c.extra!.triangle]) {
      for (const text of [c.ink, c.mu]) expect(contrastRatio(text, shape)).toBeGreaterThanOrEqual(4.5);
    }
    view.unmount();
  });

  it('kodex: inner border, initial in a gold box with a red letter, the other letters in the word element', async () => {
    const view = await mountSkin('kodex');
    // the mountSkin "casa" word: C drop cap + asa
    const c = light('kodex');
    expect(view.getByText('asa')).toBeTruthy();
    expect(view.getAllByTestId('skin-kodex-initial')).toHaveLength(1);
    expect(flat(view.getByTestId('skin-kodex-initial').props.style)).toMatchObject({ backgroundColor: c.b });
    expect(flat(view.getByText('C').props.style).color).toBe(c.a);
    expect(flat(view.getByTestId('decor-kodex-inner').props.style)).toMatchObject({
      top: 4,
      borderWidth: 1,
      borderColor: c.border,
    });
    view.unmount();
  });

  it('kodex at night: the initial stays gold with a red letter that reads on it', async () => {
    scheme.mockReturnValue('dark');
    const view = await mountSkin('kodex');
    const c = SKINS.kodex.colors.dark!;
    expect(flat(view.getByTestId('skin-kodex-initial').props.style)).toMatchObject({ backgroundColor: c.b, borderColor: c.border });
    expect(contrastRatio(flat(view.getByText('C').props.style).color as string, c.b!)).toBeGreaterThanOrEqual(4.5);
    expect(flat(view.getByTestId('decor-kodex-inner').props.style)).toMatchObject({ borderColor: c.border });
    view.unmount();
  });

  it('graffiti: -2° card, two drips at the bottom of the border, word b, title c color', async () => {
    const view = await mountSkin(
      'graffiti',
      <SkinHeader>
        <KText variant="title" style={{ color: '#FFFFFF' }}>Cim</KText>
      </SkinHeader>,
    );
    const c = SKINS.graffiti.colors.dark!;
    expect(flat(view.getByTestId('skin-graffiti-frame').props.style).transform).toEqual([{ rotate: '-2deg' }]);
    const drips = view.getAllByTestId('decor-graffiti-drip');
    expect(drips).toHaveLength(2);
    expect(flat(drips[0].props.style).bottom).toBeLessThan(0);
    expect(flat(view.getByText('casa').props.style).color).toBe(c.b);
    expect(flat(view.getByText('Cim').props.style).color).toBe(c.c);
    view.unmount();
  });

  it('the decor files use only View / Text: no SVG, expo-image or other native dependency', () => {
    const dir = path.join(__dirname, '..');
    for (const file of [
      'partsE2.tsx', 'diszlexia.tsx', 'plakat.tsx', 'bauhaus.tsx', 'popart.tsx', 'szecesszio.tsx', 'kalocsai.tsx',
      'memphis.tsx', 'kodex.tsx', 'graffiti.tsx',
    ]) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(src).not.toMatch(/react-native-svg|expo-image|expo-linear-gradient|lottie/);
    }
  });
});
