import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { ActionButton } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { reminderAvailable, useDailyReminder } from '@/lib/dailyReminder';
import { t } from '@/lib/i18n';
import { addDays, type Sm2Card } from '@/lib/sm2';
import { useTheme } from '@/lib/ThemeContext';
import { styles as pcicStyles } from './pcicStyles';

/** The words that come up on the next learning day: the reviews due by then, and the cards parked until tomorrow. */
export function dueTomorrow(cards: Iterable<Sm2Card>, srsDay: string, parked: readonly Sm2Card[]): number {
  if (!srsDay) return parked.length;
  const day = addDays(srsDay, 1);
  const ids = new Set(parked.map((c) => c.itemId));
  for (const c of cards) if ((c.state === 'review' || c.state === 'learning') && c.due <= day) ids.add(c.itemId);
  return ids.size;
}

// On the "done for today" screen: what waits tomorrow, and on Android the offer of a reminder (while it is off).
export default function TomorrowNote({ cards, srsDay, parked, color }: { cards: Map<string, Sm2Card>; srsDay: string; parked: readonly Sm2Card[]; color: string }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().pcic;
  const reminder = useDailyReminder();
  const [offered] = useState(() => reminderAvailable() && !reminder.on);
  const n = dueTomorrow(cards.values(), srsDay, parked);
  if (n === 0 && !offered) return null;
  return (
    <View style={styles.box}>
      {n > 0 ? <Text testID="learn-tomorrow" style={[styles.text, { color }]}>{s.tomorrowNote(n)}</Text> : null}
      {offered && (reminder.on || reminder.denied) ? <Text testID="learn-remind-note" style={[styles.text, { color }]}>{reminder.on ? s.remindOn : s.remindDenied}</Text> : null}
      {offered && !reminder.on && !reminder.denied ? (
        <ActionButton
          testID="learn-remind"
          label={s.remindAsk}
          onPress={() => void reminder.set(true)}
          fill="paper"
          classicStyle={[pcicStyles.checkBtn, { backgroundColor: colors.tint }]}
          classicTextStyle={pcicStyles.checkBtnText}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: spacing.sm },
  text: { fontSize: fontSize.md, textAlign: 'center' },
});
