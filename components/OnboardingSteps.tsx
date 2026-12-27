import { Image, Pressable, ScrollView, StyleSheet, Text as RNText, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { ONBOARDING_SKINS, SKINS, SKIN_IDS, legibleOn, type SkinId } from '@/constants/Skins';
import { radiusStyle, roleColor } from '@/components/grammar/Brutal';
import { STAGE_CONTENT } from '@/components/StartStage';
import SlantFill from '@/components/SlantFill';
import { ActionButton } from '@/components/grammar/Themed';
import { useGrammarColors, grammarColorsFor } from '@/lib/grammarColors';
import { getPcicTarget } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { sampleWordFor } from '@/lib/languages';
import { themeKeyFor } from '@/lib/skinTheme';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';
import { useTheme } from '@/lib/ThemeContext';

// The two new onboarding steps, the intro ("How it works") and the theme picker.
// In the style of today's onboarding: centred content, the title is welcomeStyle (given by the caller),
// BrutalButton on the brutalist palette, today's round button on classic.

function StartButton({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  const wide = useWideLayout();
  return (
    <ActionButton
      testID={testID}
      label={label}
      onPress={onPress}
      fill={wide ? 'a' : undefined}
      brutalStyle={wide ? styles.wideBtn : styles.brutalBtn}
      classicStyle={[styles.startBtn, { backgroundColor: Colors[theme].tint }]}
      classicTextStyle={[styles.startBtnText, { color: Colors[theme].onTint }]}
    />
  );
}

// The intro: the first point and the highlighted "Don't overdo it" box, the closing line faint.
export function OnboardingIntro({ titleStyle, onStart }: { titleStyle: StyleProp<TextStyle>; onStart: () => void }) {
  const { theme } = useTheme();
  const g = useGrammarColors();
  const { shape } = useSkin().skin;
  const wide = useWideLayout();
  const i = t().intro;
  const box = g.brutal ? { borderWidth: shape.borderWidth, ...radiusStyle(shape.radius) } : { borderWidth: 2, borderRadius: 12 };
  const lines = [i.words, i.grammar, i.exam, i.repetition];
  return (
    <ScrollView
      testID="onboarding-intro"
      style={{ backgroundColor: Colors[theme].background }}
      contentContainerStyle={[styles.scroll, wide && styles.wideScroll]}
    >
      <Text variant="title" style={[titleStyle, wide && styles.wideTitle]}>{i.title}</Text>
      <View testID="intro-first" style={[styles.box, box, { borderColor: g.a, backgroundColor: g.paper }]}>
        <Text style={[styles.itemText, { color: g.ink }]}>{i.first}</Text>
      </View>
      {lines.map((line) => (
        <View key={line} style={styles.row}>
          <Text style={[styles.bullet, { color: legibleOn(g.a, g.bg, 3) }]}>•</Text>
          <Text style={[styles.itemText, styles.rowText, { color: g.ink }]}>{line}</Text>
        </View>
      ))}
      <View testID="intro-overdo" style={[styles.box, box, { borderColor: g.brutal ? roleColor(g, shape.borderColor) : g.b, backgroundColor: g.b }]}>
        <Text style={[styles.itemText, { color: g.onB }]}>{i.overdo}</Text>
      </View>
      <Text testID="intro-closing" style={[styles.closing, { color: g.mu }]}>{i.closing}</Text>
      <StartButton testID="onboarding-intro-start" label={i.start} onPress={onStart} />
    </ScrollView>
  );
}

// One look as a sample: its own ground, the sample word in its font and colour, its little picture, the "I know" pill and
// the name. Not KText: the row shows ITS OWN theme, not the active one.
function LookSampleRow({ id, selected, wide, onPress }: { id: SkinId; selected: boolean; wide: boolean; onPress: () => void }) {
  const active = useGrammarColors();
  const o = t().onboardingTheme;
  const skin = SKINS[id];
  const c = grammarColorsFor(themeKeyFor(id, skin.modes[0], 'brand'));
  const art = LOOK_ART[skin.look ?? 'night'];
  const font = (name: string | null) => (name ? { fontFamily: name } : null);
  const radius = radiusStyle(skin.shape.radius);
  const slant = skin.shape.slant;
  return (
    <Pressable
      testID={`onboarding-theme-${id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t().skins.names[id]}
      accessibilityState={{ selected }}
      style={[styles.ring, radius, wide && styles.wideRing, { borderColor: selected ? active.ink : 'transparent' }]}
    >
      <View style={[styles.sample, wide && styles.wideSample, { backgroundColor: c.bg, borderColor: id === 'night' ? c.border : c.mu }, radius]}>
        <View style={styles.sampleText}>
          <RNText style={[styles.word, { color: skin.look === 'line' || skin.look === 'race' ? c.ink : c.a }, font(skin.fonts.word)]}>{sampleWordFor(getPcicTarget())}</RNText>
          {/* the name beside the pill: six looks stand under each other on a phone */}
          <View style={styles.sampleFoot}>
          <View style={[styles.know, slant ? null : { backgroundColor: c.a, ...radiusStyle(skin.shape.buttonRadius) }]}>
            {slant ? <SlantFill color={c.a} cut={8} height={29} /> : null}
            <RNText style={[styles.knowText, { color: c.onA }, font(skin.fonts.body)]}>{o.know}</RNText>
          </View>
          <RNText testID={`onboarding-theme-name-${id}`} style={[styles.name, { color: c.ink }, font(skin.fonts.body)]}>
            {t().skins.names[id]}
          </RNText>
          </View>
        </View>
        <View testID={`onboarding-theme-art-${id}`}>
          <Image source={art.source} style={{ width: ART_WIDTH, height: ART_WIDTH / art.ratio, borderRadius: skin.look === 'night' ? 10 : 0 }} resizeMode="contain" accessible={false} />
        </View>
      </View>
    </Pressable>
  );
}

// The theme step: the six looks (ONBOARDING_SKINS); tapping applies one at once, "Continue" moves on.
// On a phone six rows are taller than a small screen: "Continue" stands under the scroller, always in view.
export function OnboardingThemeStep({ titleStyle, onNext }: { titleStyle: StyleProp<TextStyle>; onNext: () => void }) {
  const { theme, setSkin, keepStartSkin } = useTheme();
  const g = useGrammarColors();
  const { id } = useSkin();
  const o = t().onboardingTheme;
  // A wide window: the looks two by two beside the picture of the chosen one (components/StartStage.tsx).
  const wide = useWideLayout();
  const next = <StartButton testID="onboarding-theme-next" label={o.next} onPress={() => { keepStartSkin?.(); onNext(); }} />;
  return (
    <View style={[styles.fill, { backgroundColor: Colors[theme].background }]}>
      <ScrollView testID="onboarding-theme" style={styles.fill} contentContainerStyle={[styles.scroll, wide ? styles.wideLooksScroll : styles.looksScroll]}>
        <Text variant="title" style={[titleStyle, wide ? styles.wideTitle : styles.looksTitle]}>{o.title}</Text>
        <View testID="onboarding-looks-row" style={[styles.looks, wide && styles.wideLooks]}>
          {ONBOARDING_SKINS.map((skinId) => (
            <LookSampleRow key={skinId} id={skinId} selected={id === skinId} wide={wide} onPress={() => setSkin(skinId)} />
          ))}
        </View>
        <Text style={[styles.later, { color: g.mu }]}>{o.later(SKIN_IDS.length - ONBOARDING_SKINS.length)}</Text>
        {wide ? next : null}
      </ScrollView>
      {wide ? null : <View style={styles.footer}>{next}</View>}
    </View>
  );
}

const ART_WIDTH = 100;
const STAGE_LOOKS = 640;

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  fill: { flex: 1 },
  looksScroll: { paddingVertical: 12, gap: 4 },
  looksTitle: { marginBottom: 8 },
  footer: { alignItems: 'center', paddingVertical: 10 },
  brutalBtn: { minWidth: 240 },
  startBtn: { paddingVertical: 16, paddingHorizontal: 40, borderRadius: 14 },
  startBtnText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  box: { alignSelf: 'stretch', padding: 12 },
  itemText: { fontSize: 16, lineHeight: 22 },
  row: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  rowText: { flex: 1 },
  bullet: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  closing: { fontSize: 14, textAlign: 'center', marginTop: 4, marginBottom: 12 },
  looks: { alignSelf: 'stretch', gap: 4 },
  wideLooks: { gap: 8, flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center', width: '100%', maxWidth: STAGE_LOOKS },
  wideScroll: { alignSelf: 'center', width: '100%', maxWidth: STAGE_CONTENT + 48 },
  wideLooksScroll: { alignSelf: 'center', width: '100%', maxWidth: STAGE_LOOKS + 48 },
  wideTitle: { alignSelf: 'stretch' },
  wideBtn: { alignSelf: 'stretch' },
  ring: { alignSelf: 'stretch', borderWidth: 3, padding: 3 },
  wideRing: { flexGrow: 1, flexBasis: '45%' },
  wideSample: { flex: 1, minHeight: 116 },
  sampleFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2 },
  sample: { minHeight: 82, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 3 },
  sampleText: { flexShrink: 1, alignItems: 'flex-start', gap: 6 },
  word: { fontSize: 26 },
  know: { paddingHorizontal: 14, paddingVertical: 6 },
  knowText: { fontSize: 14 },
  name: { fontSize: 13 },
  later: { fontSize: 14, textAlign: 'center', marginTop: 4, marginBottom: 12 },
});
