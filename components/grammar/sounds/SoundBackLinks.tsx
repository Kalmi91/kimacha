import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { ChipRow, LessonChip } from '@/components/grammar/LessonChip';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { inLang, SOUND_LESSONS } from '@/lib/grammar/sounds';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// On a Hungarian grammar lesson: the sound lessons that lead to it, so that the way goes back too.
export default function SoundBackLinks({ topic, contentLang }: { topic: string; contentLang: ContentLang }) {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const s = t().grammar;
  const lessons = SOUND_LESSONS.filter((l) => l.grammar.topic === topic);
  if (lessons.length === 0) return null;
  return (
    <View testID="sound-back-links" style={styles.box}>
      <Text style={[styles.text, { color: colors.textMuted }]}>{s.soundsBehind}</Text>
      <ChipRow>
        {lessons.map((lesson) => (
          <LessonChip key={lesson.id} testID={`sound-back-${lesson.id}`} selected={false} label={inLang(lesson.title, contentLang)} onPress={() => router.push({ pathname: '/grammar/sounds', params: { lesson: lesson.id } })} />
        ))}
      </ChipRow>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, marginTop: spacing.md },
  text: { fontSize: fontSize.sm },
});
