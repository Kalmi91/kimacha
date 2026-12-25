import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { useRouter } from 'expo-router';

import { BrutalBox } from '@/components/grammar/Brutal';
import Choice from '@/components/skins/Choice';
import { SkinBackdrop } from '@/components/skins/Slots';
import ThemeSwatch from '@/components/skins/ThemeSwatch';
import { PALETTE_FILLS, type FillPaletteId } from '@/constants/GrammarPalettes';
import { SKIN_GROUPS, SKINS, type SkinId } from '@/constants/Skins';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { PAGE, useColumnWidth, useWideLayout } from '@/lib/useWideLayout';
import { useTheme } from '@/lib/ThemeContext';
import { openVotePage } from '@/lib/voteLink';
import { useSkin } from '@/lib/useSkin';
import ScreenFeedback from '@/lib/screenFeedback';
import { getPcicTarget } from '@/data/pcic';
import { pairOf } from '@/lib/languagePair';

// The theme picker. A 4-column grid per group (the theme's background, "Aa" in the title font,
// a 5 px `a`-colour stripe, the name below it); tapping applies it at once. At the top the My mix entry; for a
// two-mode theme the Auto / Light / Dark picker, for a single-mode theme a single line in its place; under Neo-brutal
// the 5 current sub-palettes.

const PALETTE_ORDER: FillPaletteId[] = ['brand', 'electric', 'lime', 'cyan', 'orange'];

function MixEntry({ active, onPress }: { active: boolean; onPress: () => void }) {
  const g = useGrammarColors();
  const content: ReactNode = (
    <>
      <Text style={[styles.mixName, { color: g.ink }]}>
        {active ? '✓ ' : ''}
        {t().skins.names.mix}
      </Text>
      <Text style={[styles.chevron, { color: g.ink }]}>›</Text>
    </>
  );
  if (g.brutal) {
    return (
      <BrutalBox testID="themes-mix-entry" offset={2} onPress={onPress} style={styles.mixOuter} boxStyle={styles.mixBox}>
        {content}
      </BrutalBox>
    );
  }
  return (
    <Pressable testID="themes-mix-entry" accessibilityRole="button" onPress={onPress} style={[styles.mixBox, styles.mixPlain, { backgroundColor: g.paper }]}>
      {content}
    </Pressable>
  );
}

export default function ThemesScreen() {
  const router = useRouter();
  const s = t();
  const g = useGrammarColors();
  const { skin: chosen, setSkin, override, setOverride, grammarPalette, setGrammarPalette } = useTheme();
  const { mode, modeLocked } = useSkin();

  const modeOptions: { icon: string; label: string; value: 'system' | 'light' | 'dark' }[] = [
    { icon: '🔄', label: s.settings.themeAuto, value: 'system' },
    { icon: '☀️', label: s.settings.themeLight, value: 'light' },
    { icon: '🌙', label: s.settings.themeDark, value: 'dark' },
  ];
  const paletteLabels: Record<FillPaletteId, string> = {
    brand: s.settings.paletteBrand,
    electric: s.settings.paletteElectric,
    lime: s.settings.paletteLime,
    cyan: s.settings.paletteCyan,
    orange: s.settings.paletteOrange,
  };
  // The old 'classic' palette value equals 'brand' under Neo-brutal.
  const activePalette = grammarPalette === 'classic' ? 'brand' : grammarPalette;

  // The Classic tile also sets the old 'classic' palette value (today's behaviour); the Neo-brutal
  // tile, when stepping back from classic, sets the 'brand' sub-palette.
  useColumnWidth(PAGE);
  const wide = useWideLayout();
  const pick = (id: SkinId) => {
    setSkin(id);
    if (id === 'classic') setGrammarPalette('classic');
    else if (id === 'brutal' && grammarPalette === 'classic') setGrammarPalette('brand');
  };

  return (
    <View style={[styles.screen, { backgroundColor: g.bg }]}>
      <SkinBackdrop />
      <ScreenHeader testID="themes-back" onBack={() => router.back()} title={s.settings.themes.title} iconColor={g.ink} titleColor={g.ink} />

      <ScrollView contentContainerStyle={styles.container}>
        <MixEntry active={chosen === 'mix'} onPress={() => router.push('/theme-mix')} />

        {modeLocked ? (
          <Text testID="themes-one-look" style={[styles.oneLook, { color: g.mu }]}>
            {s.settings.themes.oneLook}
          </Text>
        ) : (
          <View testID="themes-mode" style={styles.modeRow}>
            {modeOptions.map((opt) => (
              <Choice
                key={opt.value}
                testID={`themes-mode-${opt.value}`}
                selected={override === opt.value}
                onPress={() => setOverride(opt.value)}
                label={opt.label}
                leading={<Text style={styles.modeIcon}>{opt.icon}</Text>}
                stacked
                style={styles.flex1}
              />
            ))}
          </View>
        )}

        {SKIN_GROUPS.map((group) => (
          <View key={group.id} testID={`themes-group-${group.id}`}>
            <Text style={[styles.groupTitle, { color: g.mu }]}>{s.skins.groups[group.id]}</Text>
            <View style={styles.grid}>
              {group.skins.map((id) => {
                const selected = chosen === id;
                return (
                  <Pressable
                    key={id}
                    testID={`theme-tile-${id}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => pick(id)}
                    style={[styles.tile, wide && styles.wideTile]}
                  >
                    <View testID={id === 'classic' ? 'palette-classic' : undefined} style={[styles.ring, { borderColor: selected ? g.ink : 'transparent' }]}>
                      <ThemeSwatch skin={SKINS[id]} mode={mode} />
                    </View>
                    <Text numberOfLines={2} style={[styles.tileName, { color: g.ink }]}>
                      {s.skins.names[id]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {group.skins.includes('brutal') && chosen === 'brutal' && (
              <View testID="themes-palettes" style={styles.paletteRow}>
                {PALETTE_ORDER.map((id) => (
                  <Choice
                    key={id}
                    testID={`palette-${id}`}
                    selected={activePalette === id}
                    onPress={() => setGrammarPalette(id)}
                    label={paletteLabels[id]}
                    leading={
                      <View style={styles.paletteDots}>
                        <View style={[styles.paletteDot, { backgroundColor: PALETTE_FILLS[id].a, borderColor: g.ink }]} />
                        <View style={[styles.paletteDot, { backgroundColor: PALETTE_FILLS[id].b, borderColor: g.ink }]} />
                      </View>
                    }
                    style={styles.paletteChoice}
                  />
                ))}
              </View>
            )}
          </View>
        ))}

        <View testID="themes-thanks" style={styles.thanks}>
          <Text style={[styles.thanksText, { color: g.ink }]}>{s.looksNews.thanks}</Text>
          <Pressable testID="themes-vote" accessibilityRole="link" onPress={openVotePage} style={styles.voteLink}>
            <Text style={[styles.voteText, { color: g.ink }]}>{s.looksNews.vote}</Text>
          </Pressable>
        </View>
      </ScrollView>
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(getPcicTarget())} currentCard="settings-themes" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { padding: 20, paddingBottom: 48 },
  mixOuter: { marginBottom: 16 },
  mixBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16 },
  mixPlain: { borderRadius: 14, marginBottom: 16 },
  mixName: { fontSize: 16, fontWeight: '600' },
  chevron: { fontSize: 22, fontWeight: '700' },
  modeRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  flex1: { flex: 1 },
  // mode button (3 columns): icon on top (16), smaller one-line label (11).
  modeIcon: { fontSize: 16 },
  oneLook: { fontSize: 13, marginBottom: 16 },
  groupTitle: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, marginTop: 8, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 12, marginBottom: 12 },
  tile: { width: '22.5%' },
  wideTile: { width: 148 },
  ring: { padding: 3, borderWidth: 2 },
  tileName: { fontSize: 11, textAlign: 'center', marginTop: 4 },
  paletteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  paletteChoice: { flexBasis: '47%', flexGrow: 1 },
  paletteDots: { flexDirection: 'row', gap: 3 },
  paletteDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  thanks: { marginTop: 16, gap: 4 },
  thanksText: { fontSize: 14, lineHeight: 20 },
  voteLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  voteText: { fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
});
