import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { ActionButton } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { reminderAvailable, useDailyReminder } from '@/lib/dailyReminder';
import { t } from '@/lib/i18n';
import { recallDue, type FlowRow } from '@/lib/learn/a1Flow';
import { addDays, type Sm2Card } from '@/lib/sm2';
import { useTheme } from '@/lib/ThemeContext';
import { styles as pcicStyles } from './pcicStyles';

/**
 * The words that come up on the next learning day: the reviews due by then, the cards parked until tomorrow, and the A1 beginner
 * words that come back as a recall card (still 'new' cards, so the reviews do not have them).
 */
export function dueTomorrow(cards: Iterable<Sm2Card>, srsDay: string, parked: readonly Sm2Card[], flowRows: readonly FlowRow[] = [], today = srsDay): number {
  const ids = new Set(parked.map((c) => c.itemId));
  if (today) for (const r of recallDue(flowRows, addDays(today, 1))) ids.add(r.itemId);
  if (!srsDay) return ids.size;
  const day = addDays(srsDay, 1);
  for (const c of cards) if ((c.state === 'review' || c.state === 'learning') && c.due <= day) ids.add(c.itemId);
  return ids.size;
}

// On the "done for today" screen: what waits tomorrow, and on Android the offer of a reminder (while it is off).
type Props = {
  cards: Map<string, Sm2Card>;
  srsDay: string;
  parked: readonly Sm2Card[];
  flowRows?: readonly FlowRow[];
  today?: string;
  color: string;
  /** Another text for the line, from the number of words. */
  line?: (n: number) => string;
};

export default function TomorrowNote({ cards, srsDay, parked, flowRows, today, color, line }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().pcic;
  const reminder = useDailyReminder();
  const [offered] = useState(() => reminderAvailable() && !reminder.on);
  const n = dueTomorrow(cards.values(), srsDay, parked, flowRows, today);
  if (n === 0 && !offered) return null;
  return (
    <View style={styles.box}>
      {n > 0 ? <Text testID="learn-tomorrow" style={[styles.text, { color }]}>{(line ?? s.tomorrowNote)(n)}</Text> : null}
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
