import { useCallback, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { PCIC_VIEW_LEVELS, pcicItemsForLevel } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { useLearner } from '@/lib/learner';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// Settings: the level the learner studies, one button per level that has words. `Row` is the settings row of the caller (SettingsScreen.tsx).
export default function LevelChoice({ Row }: { Row: (props: { children: ReactNode }) => ReactNode }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { level, refresh, setLevel } = useLearner();
  useScreenLoad(useCallback(() => refresh(['level']), [refresh]));
  return (
    <Row>
      <View style={styles.column}>
        <Text style={[styles.label, { color: colors.text }]}>{t().levelCard.title}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t().levelCard.title} style={styles.levels}>
          {PCIC_VIEW_LEVELS.filter((l) => pcicItemsForLevel(l).length > 0).map((l) => (
            <Pressable
              key={l}
              testID={`settings-level-${l}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: l === level }}
              onPress={() => setLevel(l)}
              style={[styles.level, l === level ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.border }]}
            >
              <Text style={[styles.text, { color: l === level ? colors.onTint : colors.text }]}>{l}</Text>
            </Pressable>
          ))}
        </View>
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
