import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, spacing, tapTarget } from '@/constants/Theme';
import { inLang, SOUND_WORDS } from '@/lib/grammar/sounds';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { playLetterSound, wordKey } from '@/lib/letterSound';
import { useTheme } from '@/lib/ThemeContext';

// A word that says itself on a tap, with its meaning beside it.
export default function SoundWordRow({ word, contentLang }: { word: string; contentLang: ContentLang }) {
  const colors = Colors[useTheme().theme];
  return (
    <View style={styles.row}>
      <SpeakButton
        testID={`sound-word-${word}`}
        playing={false}
        label={word}
        onPress={() => playLetterSound(wordKey(word))}
        style={styles.play}
        iconStyle={styles.word}
        labelStyle={[styles.word, { color: colors.text }]}
      />
      <Text style={[styles.meaning, { color: colors.textMuted }]}>{inLang(SOUND_WORDS[word], contentLang)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  play: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: tapTarget },
  word: { fontSize: fontSize.lg },
  meaning: { flex: 1, fontSize: fontSize.md },
});
