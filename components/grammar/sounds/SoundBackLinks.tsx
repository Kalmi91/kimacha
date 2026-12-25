import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { ChipRow, LessonChip } from '@/components/grammar/LessonChip';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { inLang, soundCourse } from '@/lib/grammar/sounds';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { useTheme } from '@/lib/ThemeContext';

// On a grammar lesson: the sound lessons that lead to it, so that the way goes back too.
export default function SoundBackLinks({ lang, topic, contentLang }: { lang: Lang; topic: string; contentLang: ContentLang }) {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const s = t().grammar;
  const lessons = soundCourse(lang).lessons.filter((l) => l.grammar.topic === topic);
  if (lessons.length === 0) return null;
  return (
    <View testID="sound-back-links" style={styles.box}>
      <Text style={[styles.text, { color: colors.textMuted }]}>{s.soundsBehind}</Text>
      <ChipRow>
        {lessons.map((lesson) => (
          <LessonChip key={lesson.id} testID={`sound-back-${lesson.id}`} selected={false} label={inLang(lesson.title, contentLang)} onPress={() => router.push({ pathname: '/grammar/sounds', params: { lang, lesson: lesson.id } })} />
        ))}
      </ChipRow>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, marginTop: spacing.md },
  text: { fontSize: fontSize.sm },
});
