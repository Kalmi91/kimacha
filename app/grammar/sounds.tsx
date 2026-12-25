import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import { ChipRow } from '@/components/grammar/LessonChip';
import SoundLetterCard from '@/components/grammar/sounds/SoundLetterCard';
import { BlendStep, BuildStep, ListenStep, PairStep } from '@/components/grammar/sounds/SoundSteps';
import SoundTile from '@/components/grammar/sounds/SoundTile';
import { ActionButton } from '@/components/grammar/Themed';
import InlineAction from '@/components/learn/InlineAction';
import RoundHeader from '@/components/RoundHeader';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { closeOrCourse } from '@/lib/closeScreen';
import { inLang, SCORED_QUESTIONS, signKey, SOUND_LESSONS, SOUND_LETTERS, soundRound, SOUNDS_PROGRESS_KEY, type SoundLesson } from '@/lib/grammar/sounds';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { sourceFor } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { countLearningToday } from '@/lib/learningDay';
import { letterKey, playLetterSound, stopLetterSound } from '@/lib/letterSound';
import { useTheme } from '@/lib/ThemeContext';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { useSessionProgress } from '@/lib/useSessionProgress';
import { awardXp } from '@/lib/xpAward';

const ABC_LESSON = '/grammar/kiejtes-abc';

// The sound lessons of Hungarian, opened from the board on the ABC lesson (components/grammar/sounds/SoundBoard.tsx):
// `letter` = one letter's card, `lesson` = a round of that lesson.
export default function SoundsScreen() {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const { letter, lesson: lessonId } = useLocalSearchParams<{ letter?: string; lesson?: string }>();
  const { refresh } = useLearner();
  const [contentLang, setContentLang] = useState<ContentLang>('en');
  useLoadOnMount(useCallback(async () => setContentLang(sourceFor('hu', (await refresh(['direction'])).source) as ContentLang), [refresh]));
  useEffect(() => stopLetterSound, []);

  const lesson = SOUND_LESSONS.find((l) => l.id === lessonId);
  const close = () => closeOrCourse(router);
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {lesson ? (
        <LessonRound key={lesson.id} lesson={lesson} contentLang={contentLang} onClose={close} />
      ) : (
        <Letter letter={letter && letter in SOUND_LETTERS ? letter : 'a'} contentLang={contentLang} onClose={close} />
      )}
    </View>
  );
}

type PartProps = { contentLang: ContentLang; onClose: () => void };

function Letter({ letter, contentLang, onClose }: PartProps & { letter: string }) {
  const colors = Colors[useTheme().theme];
  const router = useRouter();
  const s = t().grammar;
  useEffect(() => playLetterSound(letterKey(letter)), [letter]);
  const lesson = SOUND_LESSONS.find((l) => l.letters.includes(letter));
  const similar = SOUND_LETTERS[letter].mix;
  return (
    <>
      <RoundHeader onExit={onClose} exitTestID="sound-close" xp={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <ChipRow style={styles.center}>
          <SoundTile testID="sound-letter" letter={letter} selected onPress={() => playLetterSound(letterKey(letter))} />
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
        {lesson ? <InlineAction tone="next" testID="sound-practise" label={s.soundsLesson(lesson.id, inLang(lesson.title, contentLang))} onPress={() => router.replace({ pathname: '/grammar/sounds', params: { lesson: lesson.id } })} /> : null}
      </ScrollView>
    </>
  );
}

function LessonRound({ lesson, contentLang, onClose }: PartProps & { lesson: SoundLesson }) {
  const { persistRow } = useSessionProgress();
  const [steps, setSteps] = useState(() => soundRound(lesson));
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [mixed, setMixed] = useState<string[]>([]);

  // `wrong`: the letters a scored step was missed on; undefined for a step without a score
  const next = (wrong?: string[]) => {
    const step = steps[at];
    const nowRight = right + (wrong?.length === 0 ? 1 : 0);
    const nowMixed = [...new Set([...mixed, ...(wrong ?? [])])];
    if (nowRight > right) {
      const word = step.kind === 'pair' ? step.said : step.kind === 'build' ? step.parts.join('') : '';
      awardXp('grammar', `sounds-${lesson.id}:${word}`).catch(() => undefined);
    }
    setRight(nowRight);
    setMixed(nowMixed);
    setAt(at + 1);
    if (at + 1 === steps.length) {
      persistRow(SOUNDS_PROGRESS_KEY, lesson.id, 'done', { right: nowRight, mixed: nowMixed });
      void countLearningToday().catch(() => undefined);
    }
  };
  const again = () => {
    setSteps(soundRound(lesson));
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
  const following = SOUND_LESSONS[SOUND_LESSONS.indexOf(lesson) + 1];
  const button = (testID: string, label: string, onPress: () => void) => (
    <ActionButton testID={testID} label={label} onPress={onPress} fill="paper" classicStyle={[styles.button, { borderColor: colors.tint }]} classicTextStyle={[styles.buttonText, { color: colors.tint }]} />
  );
  return (
    <>
      <Text variant="title" testID="sound-score" style={[styles.score, { color: colors.text }]}>{s.soundsScore(right, SCORED_QUESTIONS)}</Text>
      <Card classicStyle={styles.card} boxStyle={styles.gap}>
        <Text style={[styles.text, { color: colors.text }]}>{mixed.length > 0 ? s.soundsStillMixed : s.soundsNoneMixed}</Text>
        {mixed.length > 0 ? (
          <ChipRow>
            {mixed.map((letter) => <SoundTile key={letter} testID={`sound-mixed-${letter}`} letter={letter} state="mixed" onPress={() => playLetterSound(signKey(letter))} />)}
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
        <InlineAction tone="next" testID="sound-following" label={s.soundsLesson(following.id, inLang(following.title, contentLang))} onPress={() => router.replace({ pathname: '/grammar/sounds', params: { lesson: following.id } })} />
      ) : (
        <InlineAction tone="next" testID="sound-board-back" label={s.soundsBack} onPress={() => (router.canGoBack() ? router.back() : router.replace(ABC_LESSON as never))} />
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
