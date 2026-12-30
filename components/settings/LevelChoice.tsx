import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import PlacementEntry from '@/components/exam/PlacementEntry';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { PCIC_VIEW_LEVELS, pcicItemsForLevel, type PcicLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { useLearner } from '@/lib/learner';
import { clearLevelResume } from '@/lib/learnResume';
import { activeBand, levelName, loadBand, saveBand, splitBands, type PcicBand } from '@/lib/pcicBands';
import { cardsForLevel } from '@/lib/pcicLevels';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

const idsOf = (level: PcicLevel) => pcicItemsForLevel(level).map((item) => item.id);

// Settings, the only place to change the level: one button per level that has words (a split level has two, lib/pcicBands.ts), and the
// placement test. `Row` is the settings row of the caller (SettingsScreen.tsx).
export default function LevelChoice({ Row }: { Row: (props: { children: ReactNode }) => ReactNode }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const router = useRouter();
  const { level, target, refresh, setLevel } = useLearner();
  const [band, setBand] = useState<PcicBand | null>(null);
  // `target`: the direction row above changes the level too
  const load = useCallback(async () => {
    const now = (await refresh(['direction', 'level'])).level;
    const ids = idsOf(now);
    setBand(target && splitBands(ids) ? activeBand(ids, await loadBand(getDb(), now), cardsForLevel(await getDb().getPcicCards(), now)) : null);
  }, [refresh, target]);
  useScreenLoad(load);

  const choose = async (to: PcicLevel, part: PcicBand | null) => {
    if (part && !(to === level && part === band)) {
      await saveBand(getDb(), to, part);
      await clearLevelResume(getDb(), to);
    }
    await setLevel(to);
    setBand(part);
  };

  const options = PCIC_VIEW_LEVELS.flatMap((l): { level: PcicLevel; part: PcicBand | null }[] => {
    const ids = idsOf(l);
    if (ids.length === 0) return [];
    return splitBands(ids) ? [{ level: l, part: 'easy' }, { level: l, part: 'plus' }] : [{ level: l, part: null }];
  });
  return (
    <Row>
      <View style={styles.column}>
        <Text style={[styles.label, { color: colors.text }]}>{t().levelCard.title}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t().levelCard.title} style={styles.levels}>
          {options.map(({ level: l, part }) => {
            const on = l === level && part === band;
            const name = levelName(l, part);
            return (
              <Pressable
                key={name}
                testID={`settings-level-${name}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => choose(l, part)}
                style={[styles.level, on ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.border }]}
              >
                <Text style={[styles.text, { color: on ? colors.onTint : colors.text }]}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        <PlacementEntry onPress={() => router.push('/placement')} />
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: spacing.sm },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  levels: { flexDirection: 'row', gap: spacing.sm },
  level: { flex: 1, minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
