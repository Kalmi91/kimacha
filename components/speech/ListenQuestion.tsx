import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, spacing } from '@/constants/Theme';
import { currentLanguage } from '@/lib/i18n';
import type { ListeningQuestion } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';

// One comprehension question of a listening item: the numbered question, its options (children), and, once the answers are
// checked, what a phrase of the question means (only a question with a note has this line).

interface Props {
  index: number;
  question: ListeningQuestion;
  checked: boolean;
  children: ReactNode;
}

export default function ListenQuestion({ index, question, checked, children }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const note = checked ? question.note?.[currentLanguage()] : undefined;
  return (
    <View style={styles.question}>
      <Text testID={`speech-listen-q-${index}`} style={[styles.text, { color: colors.text }]}>{`${index + 1}. ${question.q}`}</Text>
      {children}
      {note ? <Text testID={`speech-listen-q-${index}-note`} style={[styles.note, { color: colors.textMuted }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // stacked in the questions card (no flex: the card has no fixed height)
  question: { gap: spacing.sm },
  text: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  note: { fontSize: fontSize.sm, lineHeight: 20 },
});
