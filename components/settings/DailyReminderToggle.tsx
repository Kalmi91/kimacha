import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { BrutalSwitch } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { phoneReminder, useDailyReminder } from '@/lib/dailyReminder';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The content of the "Daily reminder" settings row (Android, and a browser that can send notifications). A refused permission is said in place of the hint.
export default function DailyReminderToggle() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  const { on, denied, set } = useDailyReminder();
  return (
    <>
      <View style={styles.box}>
        <Text style={[styles.label, { color: colors.text }]}>{s.settings.dailyReminder}</Text>
        <Text testID="settings-daily-reminder-hint" style={[styles.hint, { color: colors.textMuted }]}>{denied ? (phoneReminder() ? s.pcic.remindDenied : s.cloud.pushDenied) : s.settings.dailyReminderHint}</Text>
      </View>
      <BrutalSwitch testID="settings-daily-reminder" accessibilityLabel={s.settings.dailyReminder} value={on} onValueChange={(v) => void set(v)} />
    </>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, marginRight: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, fontWeight: '500', marginTop: 2 },
});
