import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { ChipRow } from '@/components/grammar/LessonChip';
import SoundArt from '@/components/grammar/sounds/SoundArt';
import SoundLetterCard from '@/components/grammar/sounds/SoundLetterCard';
import SoundTile from '@/components/grammar/sounds/SoundTile';
import SoundWordRow from '@/components/grammar/sounds/SoundWordRow';
import InlineAction from '@/components/learn/InlineAction';
import SpeakButton from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, spacing } from '@/constants/Theme';
import { inLang, letterOf, soundSign, soundWord, type SoundLesson, type SoundStep } from '@/lib/grammar/sounds';
import { useSoundCourse } from '@/lib/grammar/useSoundCourse';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

type Step<K extends SoundStep['kind']> = Extract<SoundStep, { kind: K }>;
type Props<K extends SoundStep['kind']> = {
  step: Step<K>;
  contentLang: ContentLang;
  /** To the next step. A scored step says which letters the learner mixed up (none = right). */
  onNext: (mixed?: string[]) => void;
};

function Title({ children }: { children: ReactNode }) {
  return <Text variant="title" style={[styles.title, { color: Colors[useTheme().theme].text }]}>{children}</Text>;
}

function Line({ children, testID }: { children: ReactNode; testID?: string }) {
  return <Text testID={testID} accessibilityLiveRegion={testID ? 'polite' : undefined} style={[styles.text, { color: Colors[useTheme().theme].text }]}>{children}</Text>;
}

/** The word of the question: it says itself when the question comes up, and again on every tap. */
function Heard({ word }: { word: string }) {
  const { playWord } = useSoundCourse();
  useEffect(() => playWord(word), [playWord, word]);
  return (
    <View style={styles.center}>
      <SpeakButton testID="sound-play" playing={false} round fill="a" size={96} accessibilityLabel={t().grammar.dictationPlay} iconStyle={styles.playIcon} style={styles.play} onPress={() => playWord(word)} />
    </View>
  );
}

export function ListenStep({ lesson, contentLang, onNext }: Omit<Props<'listen'>, 'step'> & { lesson: SoundLesson }) {
  const { playLetter } = useSoundCourse();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Title>{t().grammar.soundsListen}</Title>
      <Line>{inLang(lesson.tip, contentLang)}</Line>
      <ChipRow>
        {lesson.letters.map((letter) => (
          <SoundTile
            key={letter}
            testID={`sound-letter-${letter}`}
            letter={letter}
            selected={open === letter}
            onPress={() => {
              setOpen(letter);
              playLetter(letter);
            }}
          />
        ))}
      </ChipRow>
      {open ? <SoundLetterCard letter={open} contentLang={contentLang} /> : null}
      <InlineAction tone="next" testID="sound-next" onPress={() => onNext()} />
    </>
  );
}

// Two words that differ in one sound: hear one, pick it, then hear both and see what the difference is.
export function PairStep({ step, contentLang, onNext }: Props<'pair'>) {
  const s = t().grammar;
  const { course, playWord } = useSoundCourse();
  const [picked, setPicked] = useState<string | null>(null);
  const right = picked === step.said;
  return (
    <>
      <Title>{s.soundsQuestion}</Title>
      <Heard word={step.said} />
      <View style={styles.pair}>
        {step.options.map((word) => (
          <SoundTile
            key={word}
            fill
            testID={`sound-option-${word}`}
            letter={word}
            state={picked === null ? 'new' : word === step.said ? 'known' : word === picked ? 'mixed' : 'new'}
            onPress={() => {
              if (picked === null) setPicked(word);
              else playWord(word);
            }}
          />
        ))}
      </View>
      {picked !== null ? (
        <>
          <Line testID="sound-result">{`${right ? '✓' : '✗'} ${step.said}`}</Line>
          <SoundArt word={step.said} />
          <Line>{s.soundsCompare}</Line>
          {step.options.map((word) => <SoundWordRow key={word} word={word} contentLang={contentLang} />)}
          {step.letters.map((letter) => <Line key={letter}>{`${letter}: ${inLang(soundSign(course, letter).hint, contentLang)}`}</Line>)}
          <InlineAction tone="next" testID="sound-next" onPress={() => onNext(right ? [] : step.letters)} />
        </>
      ) : null}
    </>
  );
}

// Reads a word together: each step adds a sound. The learner says the whole word first, the last tap checks it.
export function BlendStep({ step, contentLang, onNext }: Props<'blend'>) {
  const s = t().grammar;
  const { playLetter, playWord } = useSoundCourse();
  const [heard, setHeard] = useState(0);
  const word = step.steps[step.steps.length - 1];
  const done = heard === step.steps.length;
  return (
    <>
      <Title>{s.soundsBlend}</Title>
      <ChipRow style={styles.blend}>
        {step.steps.map((part, i) => (
          <SoundTile
            key={part}
            testID={`sound-blend-${part}`}
            letter={part}
            empty={i > heard}
            selected={i === heard}
            onPress={() => {
              if (i === 0) playLetter(part);
              else playWord(part);
              setHeard(Math.max(heard, i + 1));
            }}
          />
        ))}
      </ChipRow>
      {heard === step.steps.length - 1 ? <Line>{s.soundsBlendTry}</Line> : null}
      {done ? (
        <>
          <SoundArt word={word} />
          <SoundWordRow word={word} contentLang={contentLang} />
          <InlineAction tone="next" testID="sound-next" onPress={() => onNext()} />
        </>
      ) : null}
    </>
  );
}

// Hear a word and put it together from its letters, with a few letters too many. A wrong word can be mended, but only the
// first try counts.
export function BuildStep({ step, contentLang, onNext }: Props<'build'>) {
  const s = t().grammar;
  const { parts, tiles } = step;
  const { playPart, playWord } = useSoundCourse();
  const word = soundWord(parts);
  // the places in `tiles` that are used, in the order of the word
  const [placed, setPlaced] = useState<number[]>([]);
  const [firstTry, setFirstTry] = useState<string[] | null>(null);
  const full = placed.length === parts.length;
  const done = full && placed.every((tile, i) => tiles[tile] === parts[i]);
  const put = (tile: number) => {
    if (full) return;
    const now = [...placed, tile];
    setPlaced(now);
    if (now.length < parts.length) {
      playPart(tiles[tile]);
      return;
    }
    playWord(word);
    setFirstTry(firstTry ?? parts.filter((part, i) => part !== tiles[now[i]]).map(letterOf));
  };
  return (
    <>
      <Title>{s.soundsBuild}</Title>
      <Heard word={word} />
      <ChipRow style={styles.blend}>
        {parts.map((_, i) => (
          <SoundTile
            key={i}
            testID={`sound-slot-${i}`}
            letter={tiles[placed[i]] ?? ''}
            empty={i >= placed.length}
            state={done ? 'known' : 'new'}
            onPress={() => (done ? playPart(parts[i]) : setPlaced(placed.filter((_p, n) => n !== i)))}
          />
        ))}
      </ChipRow>
      {done ? (
        <>
          <Line testID="sound-result">{`✓ ${word}`}</Line>
          <SoundArt word={word} />
          <SoundWordRow word={word} contentLang={contentLang} />
          <InlineAction tone="next" testID="sound-next" onPress={() => onNext(firstTry ?? [])} />
        </>
      ) : (
        <>
          {full ? <Line testID="sound-result">{`✗ ${s.soundsBuildWrong}`}</Line> : null}
          <ChipRow style={styles.blend}>
            {tiles.map((letter, i) => (
              <SoundTile key={i} testID={`sound-tile-${letter}`} letter={letter} empty={placed.includes(i)} onPress={() => put(i)} />
            ))}
          </ChipRow>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  text: { fontSize: fontSize.md },
  center: { alignItems: 'center' },
  play: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  playIcon: { fontSize: 40 },
  pair: { flexDirection: 'row', gap: spacing.md },
  blend: { justifyContent: 'center' },
});
