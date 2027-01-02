import { useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalSwitch } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { countsOn, setCounts, setTrail, stepsPossible, trailCode } from '@/lib/steps';
import { useTheme } from '@/lib/ThemeContext';

// The two switches of lib/steps.ts; `Row` is the settings row. The code is shown so that a learner can name it to the developer.
export default function StepsRows({ Row }: { Row: ComponentType<{ children: ReactNode }> }) {
  const [counts, showCounts] = useState(countsOn);
  const [code, showCode] = useState(trailCode);
  const { theme } = useTheme();
  const colors = Colors[theme];
  if (!stepsPossible()) return null;
  const s = t().steps;
  const row = (testID: string, label: string, hint: string, value: boolean, onValueChange: (on: boolean) => void) => (
    <Row>
      <View style={styles.box}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <Text testID={`${testID}-hint`} style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      </View>
      <BrutalSwitch testID={testID} accessibilityLabel={label} value={value} onValueChange={onValueChange} />
    </Row>
  );
  return (
    <>
      {row('settings-steps-counts', s.counts, s.countsHint, counts, (on) => {
        setCounts(on);
        showCounts(on);
      })}
      {row('settings-steps-trail', s.trail, code ? `${s.trailHint} ${s.code(code)}` : s.trailHint, code !== null, (on) => {
        setTrail(on);
        showCode(trailCode());
      })}
    </>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, marginRight: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, fontWeight: '500', marginTop: 2 },
});
