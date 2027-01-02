import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import WideButton from '@/components/learn/WideButton';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { CALENDAR_DAYS, calendarFileWorks, calendarReminderOffered, calendarStart, downloadCalendarFile, openGoogleCalendar } from '@/lib/calendarReminder';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// On the web's done screen: a daily event in the learner's own calendar. Android has its own reminder (TomorrowNote.tsx).
export default function CalendarReminder() {
  const { theme } = useTheme();
  const s = t();
  const [offered] = useState(() => calendarReminderOffered());
  const [open, setOpen] = useState(false);
  if (!offered) return null;
  if (!open) return <WideButton testID="learn-calendar" label={s.cloud.calendarAsk} onPress={() => setOpen(true)} fill="paper" />;
  const event = { title: s.cloud.calendarTitle, text: s.pcic.remindBody };
  const at = calendarStart(new Date());
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={styles.box}>
      <WideButton testID="learn-calendar-google" label="Google Calendar" onPress={() => openGoogleCalendar(event)} fill="paper" />
      {calendarFileWorks() ? <WideButton testID="learn-calendar-file" label={s.cloud.calendarOther} onPress={() => downloadCalendarFile(event)} fill="paper" /> : null}
      <Text testID="learn-calendar-note" style={[styles.note, { color: Colors[theme].textMuted }]}>{s.cloud.calendarNote(time, CALENDAR_DAYS)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
});
