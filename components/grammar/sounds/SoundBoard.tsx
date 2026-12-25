import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import SoundTile, { STATE_MARK, useStateColor } from '@/components/grammar/sounds/SoundTile';
import InlineAction from '@/components/learn/InlineAction';
import Colors from '@/constants/Colors';
import { fontSize, spacing } from '@/constants/Theme';
import { getDb } from '@/lib/database';
import { consonantsOf, inLang, letterState, soundResults, soundsProgressKey, type SoundLesson, type SoundResult } from '@/lib/grammar/sounds';
import { SoundCourseProvider, useSoundCourse } from '@/lib/grammar/useSoundCourse';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { useTheme } from '@/lib/ThemeContext';
import { useFocusLoad } from '@/lib/useFocusLoad';

const COLUMNS = 7;
const inRows = (letters: string[]) => Array.from({ length: Math.ceil(letters.length / COLUMNS) }, (_, i) => letters.slice(i * COLUMNS, (i + 1) * COLUMNS));

type Props = { contentLang: ContentLang };

export default function SoundBoard({ lang, contentLang }: Props & { lang: Lang }) {
  return (
    <SoundCourseProvider lang={lang}>
      <Board contentLang={contentLang} />
    </SoundCourseProvider>
  );
}

// Every letter of the language on one board. A tap opens the letter (app/grammar/sounds.tsx), and each finished lesson colours its own.
function Board({ contentLang }: Props) {
  const { lang, course } = useSoundCourse();
  const colors = Colors[useTheme().theme];
  const stateColor = useStateColor();
  const router = useRouter();
  const s = t().grammar;
  const [results, setResults] = useState<Map<string, SoundResult>>(new Map());
  useFocusLoad(useCallback(async () => setResults(soundResults(await getDb().getGameProgress(soundsProgressKey(lang)))), [lang]));

  const letters = Object.keys(course.letters);
  const known = letters.filter((l) => letterState(course, l, results) === 'known').length;
  const next = course.lessons.find((l) => !results.has(l.id));
  const row = (tiles: string[]) => (
    <View key={tiles[0]} style={styles.row}>
      {tiles.map((letter) => (
        <SoundTile
          key={letter}
          fill
          small
          testID={`sound-board-${letter}`}
          letter={letter}
          state={letterState(course, letter, results)}
          onPress={() => router.push({ pathname: '/grammar/sounds', params: { lang, letter } })}
        />
      ))}
      {Array.from({ length: COLUMNS - tiles.length }, (_, i) => <View key={i} style={styles.gap} />)}
    </View>
  );
  const lessonName = (lesson: SoundLesson) => s.soundsLesson(lesson.id, inLang(lesson.title, contentLang));
  const openLesson = (lesson: SoundLesson) => router.push({ pathname: '/grammar/sounds', params: { lang, lesson: lesson.id } });
  const caption = (text: string) => <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>;
  return (
    <View testID="sound-board" style={styles.board}>
      <Text testID="sound-board-count" style={[styles.count, { color: colors.text }]}>{`${known} / ${letters.length}`}</Text>
      {caption(lang === 'hu' ? s.soundsVowels : s.soundsVowelsPlain)}
      {course.vowels.map(row)}
      {caption(s.soundsConsonants)}
      {inRows(consonantsOf(course)).map(row)}
      <View style={styles.legend}>
        <Text style={[styles.text, { color: stateColor('known') }]}>{`${STATE_MARK.known} ${s.soundsKnown}`}</Text>
        <Text style={[styles.text, { color: stateColor('mixed') }]}>{`${STATE_MARK.mixed} ${s.soundsMixed}`}</Text>
      </View>
      {next ? (
        <InlineAction
          tone="next"
          testID="sound-board-next"
          label={lessonName(next)}
          onPress={() => openLesson(next)}
        />
      ) : null}
      {caption(s.soundsLessons)}
      <View style={styles.row}>
        {course.lessons.map((lesson) => {
          const result = results.get(lesson.id);
          const state = !result ? 'new' : result.mixed.length > 0 ? 'mixed' : 'known';
          return <SoundTile key={lesson.id} fill small testID={`sound-lesson-${lesson.id}`} letter={lesson.id} name={lessonName(lesson)} state={state} onPress={() => openLesson(lesson)} />;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.xs },
  gap: { flex: 1 },
  count: { fontSize: fontSize.xl },
  text: { fontSize: fontSize.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
});
