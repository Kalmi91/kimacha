import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import { ChipRow } from '@/components/grammar/LessonChip';
import SoundBoard from '@/components/grammar/sounds/SoundBoard';
import SoundLetterCard from '@/components/grammar/sounds/SoundLetterCard';
import { BlendStep, BuildStep, ListenStep, PairStep } from '@/components/grammar/sounds/SoundSteps';
import SoundTile from '@/components/grammar/sounds/SoundTile';
import { ActionButton } from '@/components/grammar/Themed';
import InlineAction from '@/components/learn/InlineAction';
import RoundHeader from '@/components/RoundHeader';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { closeOrCourse } from '@/lib/closeScreen';
import { inLang, SCORED_QUESTIONS, soundCourse, soundRound, soundsProgressKey, soundWord, type SoundLesson } from '@/lib/grammar/sounds';
import { SoundCourseProvider, useSoundCourse } from '@/lib/grammar/useSoundCourse';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { sourceFor, type Lang } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { countLearningToday } from '@/lib/learningDay';
import { stopLetterSound } from '@/lib/letterSound';
import { useTheme } from '@/lib/ThemeContext';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { useSessionProgress } from '@/lib/useSessionProgress';
import { awardXp } from '@/lib/xpAward';
import { noteAnswer } from '@/lib/steps';

const LANGS: readonly string[] = ['hu', 'es', 'de', 'en'] satisfies Lang[];

// The sound lessons of a language, opened from its board (components/grammar/sounds/SoundBoard.tsx): `letter` = one letter's
// card, `lesson` = a round of that lesson, neither = the board itself.
export default function SoundsScreen() {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string; letter?: string; lesson?: string }>();
  const lang = (params.lang && LANGS.includes(params.lang) ? params.lang : 'hu') as Lang;
  const { refresh } = useLearner();
  const [contentLang, setContentLang] = useState<ContentLang>('en');
  useLoadOnMount(useCallback(async () => setContentLang(sourceFor(lang, (await refresh(['direction'])).source)), [refresh, lang]));
  useEffect(() => stopLetterSound, []);

  const { lessons, letters } = soundCourse(lang);
  const lesson = lessons.find((l) => l.id === params.lesson);
  const close = () => closeOrCourse(router);
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SoundCourseProvider lang={lang}>
        {lesson ? (
          <LessonRound key={lesson.id} lesson={lesson} contentLang={contentLang} onClose={close} />
        ) : params.letter && params.letter in letters ? (
          <Letter letter={params.letter} contentLang={contentLang} onClose={close} />
        ) : (
          <>
            <RoundHeader onExit={close} exitTestID="sound-close" xp={false} />
            <ScrollView contentContainerStyle={styles.body}>
              <SoundBoard lang={lang} contentLang={contentLang} />
            </ScrollView>
          </>
        )}
      </SoundCourseProvider>
    </View>
  );
}

type PartProps = { contentLang: ContentLang; onClose: () => void };

function Letter({ letter, contentLang, onClose }: PartProps & { letter: string }) {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const s = t().grammar;
  const { lang, course, playLetter } = useSoundCourse();
  useEffect(() => playLetter(letter), [playLetter, letter]);
  const lesson = course.lessons.find((l) => l.letters.includes(letter));
  const similar = course.letters[letter].mix;
  return (
    <>
      <RoundHeader onExit={onClose} exitTestID="sound-close" xp={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <ChipRow style={styles.center}>
          <SoundTile testID="sound-letter" letter={letter} selected onPress={() => playLetter(letter)} />
        </ChipRow>
        <SoundLetterCard letter={letter} contentLang={contentLang} />
        {similar.length > 0 ? (
          <>
            <Text style={[styles.text, { color: colors.textMuted }]}>{s.soundsSimilar}</Text>
            <ChipRow>
              {similar.map((other) => <SoundTile key={other} testID={`sound-similar-${other}`} letter={other} onPress={() => router.setParams({ letter: other })} />)}
            </ChipRow>
          </>
        ) : null}
        {lesson ? <InlineAction tone="next" testID="sound-practise" label={s.soundsLesson(lesson.id, inLang(lesson.title, contentLang))} onPress={() => router.replace({ pathname: '/grammar/sounds', params: { lang, lesson: lesson.id } })} /> : null}
      </ScrollView>
    </>
  );
}

function LessonRound({ lesson, contentLang, onClose }: PartProps & { lesson: SoundLesson }) {
  const { persistRow } = useSessionProgress();
  const { lang, course } = useSoundCourse();
  const [steps, setSteps] = useState(() => soundRound(course, lesson));
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [mixed, setMixed] = useState<string[]>([]);

  // `wrong`: the letters a scored step was missed on; undefined for a step without a score
  const next = (wrong?: string[]) => {
    const step = steps[at];
    const nowRight = right + (wrong?.length === 0 ? 1 : 0);
    const nowMixed = [...new Set([...mixed, ...(wrong ?? [])])];
    if (nowRight > right) {
      const word = step.kind === 'pair' ? step.said : step.kind === 'build' ? soundWord(step.parts) : '';
      awardXp('grammar', `sounds-${lang}-${lesson.id}:${word}`).catch(() => undefined);
    }
    if (wrong) noteAnswer('grammar', `sounds-${lang}/${lesson.id}`, wrong.length === 0);
    setRight(nowRight);
    setMixed(nowMixed);
    setAt(at + 1);
    if (at + 1 === steps.length) {
      persistRow(soundsProgressKey(lang), lesson.id, 'done', { right: nowRight, mixed: nowMixed });
      void countLearningToday().catch(() => undefined);
    }
  };
  const again = () => {
    setSteps(soundRound(course, lesson));
    setAt(0);
    setRight(0);
    setMixed([]);
  };

  const step = steps[at];
  const props = { contentLang, onNext: next };
  return (
    <>
      <RoundHeader onExit={onClose} exitTestID="sound-close" progress={{ done: at, total: steps.length }} />
      <ScrollView key={at} contentContainerStyle={styles.body}>
        {!step ? <RoundEnd lesson={lesson} right={right} mixed={mixed} contentLang={contentLang} onAgain={again} /> : null}
        {step?.kind === 'listen' ? <ListenStep lesson={lesson} {...props} /> : null}
        {step?.kind === 'pair' ? <PairStep step={step} {...props} /> : null}
        {step?.kind === 'blend' ? <BlendStep step={step} {...props} /> : null}
        {step?.kind === 'build' ? <BuildStep step={step} {...props} /> : null}
      </ScrollView>
    </>
  );
}

function RoundEnd({ lesson, right, mixed, contentLang, onAgain }: { lesson: SoundLesson; right: number; mixed: string[]; contentLang: ContentLang; onAgain: () => void }) {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const s = t().grammar;
  const { lang, course, playLetter } = useSoundCourse();
  const following = course.lessons[course.lessons.indexOf(lesson) + 1];
  const button = (testID: string, label: string, onPress: () => void) => (
    <ActionButton testID={testID} label={label} onPress={onPress} fill="paper" classicStyle={[styles.button, { borderColor: colors.tint }]} classicTextStyle={[styles.buttonText, { color: colors.tintText }]} />
  );
  return (
    <>
      <Text variant="title" testID="sound-score" style={[styles.score, { color: colors.text }]}>{s.soundsScore(right, SCORED_QUESTIONS)}</Text>
      <Card classicStyle={styles.card} boxStyle={styles.gap}>
        <Text style={[styles.text, { color: colors.text }]}>{mixed.length > 0 ? s.soundsStillMixed : s.soundsNoneMixed}</Text>
        {mixed.length > 0 ? (
          <ChipRow>
            {mixed.map((letter) => <SoundTile key={letter} testID={`sound-mixed-${letter}`} letter={letter} state="mixed" onPress={() => playLetter(letter)} />)}
          </ChipRow>
        ) : null}
      </Card>
      <Card classicStyle={styles.card} boxStyle={styles.gap}>
        <Text style={[styles.text, styles.bold, { color: colors.text }]}>{s.soundsGrammar}</Text>
        <Text style={[styles.example, { color: colors.text }]}>{lesson.grammar.example}</Text>
        <Text style={[styles.text, { color: colors.text }]}>{inLang(lesson.grammar.text, contentLang)}</Text>
        {button('sound-grammar', s.soundsToGrammar, () => router.push(`/grammar/${lesson.grammar.topic}` as never))}
      </Card>
      {following ? (
        <InlineAction tone="next" testID="sound-following" label={s.soundsLesson(following.id, inLang(following.title, contentLang))} onPress={() => router.replace({ pathname: '/grammar/sounds', params: { lang, lesson: following.id } })} />
      ) : (
        <InlineAction tone="next" testID="sound-board-back" label={s.soundsBack} onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/grammar/sounds', params: { lang } }))} />
      )}
      {button('sound-again', s.soundsAgain, onAgain)}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  center: { justifyContent: 'center' },
  gap: { gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  score: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, textAlign: 'center' },
  example: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.md },
  bold: { fontWeight: fontWeight.bold },
  button: { minHeight: tapTarget, borderRadius: radius.lg, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
