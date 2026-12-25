import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, spacing, tapTarget } from '@/constants/Theme';
import { inLang } from '@/lib/grammar/sounds';
import { useSoundCourse } from '@/lib/grammar/useSoundCourse';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { useTheme } from '@/lib/ThemeContext';

// A word that says itself on a tap, with its meaning beside it.
export default function SoundWordRow({ word, contentLang }: { word: string; contentLang: ContentLang }) {
  const colors = Colors[useTheme().theme];
  const { course, playWord } = useSoundCourse();
  return (
    <View style={styles.row}>
      <SpeakButton
        testID={`sound-word-${word}`}
        playing={false}
        label={word}
        onPress={() => playWord(word)}
        style={styles.play}
        iconStyle={styles.word}
        labelStyle={[styles.word, { color: colors.text }]}
      />
      <Text style={[styles.meaning, { color: colors.textMuted }]}>{inLang(course.words[word], contentLang)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  play: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: tapTarget },
  word: { fontSize: fontSize.lg },
  meaning: { flex: 1, fontSize: fontSize.md },
});
