import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import SoundArt from '@/components/grammar/sounds/SoundArt';
import SoundWordRow from '@/components/grammar/sounds/SoundWordRow';
import Colors from '@/constants/Colors';
import { fontSize, radius, spacing } from '@/constants/Theme';
import { inLang, soundSign } from '@/lib/grammar/sounds';
import { useSoundCourse } from '@/lib/grammar/useSoundCourse';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// How a letter is said: its sign, a line of help, and words with it. The first word shows its picture.
export default function SoundLetterCard({ letter, contentLang }: { letter: string; contentLang: ContentLang }) {
  const colors = Colors[useTheme().theme];
  const { course } = useSoundCourse();
  const { ipa, hint, words } = soundSign(course, letter);
  const same = course.letters[letter]?.same;
  return (
    <View testID={`sound-card-${letter}`} style={styles.gap}>
      <Card classicStyle={styles.card}>
        <Text style={[styles.text, { color: colors.text }]}>{`${letter}  /${ipa}/`}</Text>
        <Text style={[styles.text, { color: colors.text }]}>{inLang(hint, contentLang)}</Text>
        {same ? <Text style={[styles.text, { color: colors.text }]}>{`${t().grammar.soundsSame} ${same.join(', ')}`}</Text> : null}
      </Card>
      <SoundArt word={words[0]} />
      {words.map((word) => <SoundWordRow key={word} word={word} contentLang={contentLang} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs },
  text: { fontSize: fontSize.md },
});
