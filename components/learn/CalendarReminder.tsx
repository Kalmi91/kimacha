import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import WideButton from '@/components/learn/WideButton';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { CALENDAR_DAYS, calendarFileWorks, calendarReminderOffered, calendarStart, downloadCalendarFile, openGoogleCalendar, refuseCalendarReminder } from '@/lib/calendarReminder';
import { reminderAvailable, useDailyReminder } from '@/lib/dailyReminder';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { styles as pcicStyles } from './pcicStyles';

// On the web's done screen: a notification of the browser where it can send one, or a daily event in the learner's own calendar. Android has its own reminder (TomorrowNote.tsx).
export default function CalendarReminder() {
  const { theme } = useTheme();
  const s = t();
  const reminder = useDailyReminder();
  const [offered, setOffered] = useState(() => calendarReminderOffered() && !reminder.on);
  const [open, setOpen] = useState(false);
  if (!offered) return null;
  const refuse = () => {
    refuseCalendarReminder();
    setOffered(false);
  };
  if (!open) {
    return (
      <View>
        <WideButton testID="learn-calendar" label={s.cloud.calendarAsk} onPress={() => setOpen(true)} fill="paper" />
        {/* the same small grey line as "Don't learn this" on a word */}
        <View style={pcicStyles.bottomRow}>
          <Pressable testID="learn-calendar-never" accessibilityRole="button" onPress={refuse} hitSlop={8}>
            <Text style={[pcicStyles.dontLearn, { color: Colors[theme].tabIconDefault }]}>{s.cloud.calendarNever}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  const note = (text: string) => <Text testID="learn-calendar-note" style={[styles.note, { color: Colors[theme].textMuted }]}>{text}</Text>;
  if (reminder.on) return note(s.pcic.remindOn);
  const event = { title: s.cloud.calendarTitle, text: s.pcic.remindBody };
  const at = calendarStart(new Date());
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
  return (
    <View style={styles.box}>
      {reminder.denied ? <Text testID="learn-push-denied" style={[styles.note, { color: Colors[theme].textMuted }]}>{s.cloud.pushDenied}</Text> : null}
      {reminderAvailable() && !reminder.denied ? <WideButton testID="learn-push" label={s.cloud.pushAsk} onPress={() => void reminder.set(true)} fill="a" /> : null}
      <WideButton testID="learn-calendar-google" label="Google Calendar" onPress={() => openGoogleCalendar(event)} fill="paper" />
      {calendarFileWorks() ? <WideButton testID="learn-calendar-file" label={s.cloud.calendarOther} onPress={() => downloadCalendarFile(event)} fill="paper" /> : null}
      {note(s.cloud.calendarNote(time, CALENDAR_DAYS))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
});
