import { useState, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalSwitch } from '@/components/grammar/Brutal';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { autoUpdateOn, checkForUpdate, installApk, restartToUpdate, setAutoUpdate, useSelfUpdate } from '@/lib/selfUpdate';
import { useTheme } from '@/lib/ThemeContext';

// The "Automatic updates" switch and the "Look for an update" row of the settings; `Row` is the settings row. Once something was found, a tap goes on with it.
export default function SelfUpdateRow({ Row }: { Row: ComponentType<{ onPress?: () => void; children: ReactNode }> }) {
  const state = useSelfUpdate();
  // the cat only after a tap: an automatic check that failed is no news
  const [asked, setAsked] = useState(false);
  const [auto, setAuto] = useState(autoUpdateOn);
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().selfUpdate;
  const press = () => {
    setAsked(true);
    if (state.step === 'restart') void restartToUpdate();
    else if ('apk' in state) void installApk();
    else void checkForUpdate(true);
  };
  const hint =
    state.step === 'restart' ? s.ready
    : 'apk' in state ? s.newApk(state.apk.version)
    : state.step === 'checking' ? s.checking
    : state.step === 'latest' ? s.latest
    : null;
  return (
    <>
      <Row>
        <View style={styles.box}>
          <Text style={[styles.label, { color: colors.text }]}>{s.auto}</Text>
          <Text style={[styles.hint, { color: colors.textMuted }]}>{s.autoHint}</Text>
        </View>
        <BrutalSwitch
          testID="settings-auto-update"
          accessibilityLabel={s.auto}
          value={auto}
          onValueChange={(on) => {
            setAutoUpdate(on);
            setAuto(on);
          }}
        />
      </Row>
      <Row onPress={press}>
        <View testID="settings-self-update" style={styles.box}>
          <Text style={[styles.label, { color: colors.text }]}>{s.row}</Text>
          {hint && <Text testID="settings-self-update-hint" style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>}
        </View>
      </Row>
      {asked && state.step === 'offline' && <TroubleCat testID="settings-self-update-trouble" detail={s.offline} small />}
    </>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, marginRight: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, fontWeight: '500', marginTop: 2 },
});
