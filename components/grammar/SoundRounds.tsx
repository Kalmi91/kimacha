import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { ChipRow, LessonChip } from '@/components/grammar/LessonChip';
import type { SoundsBlock } from '@/components/grammar/LetterSounds';
import SoundTile from '@/components/grammar/SoundTile';
import { ActionButton } from '@/components/grammar/Themed';
import InlineAction from '@/components/learn/InlineAction';
import SpeakButton from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { SoundWord } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { letterKey, playLetterSound, wordKey } from '@/lib/letterSound';
import { shuffleArray } from '@/lib/shuffle';
import { useTheme } from '@/lib/ThemeContext';
import { awardXp } from '@/lib/xpAward';

export const PAIR_ROUND = 10;
export const BUILD_ROUND = 6;
const EXTRA_LETTERS = 2;

const seed = () => Math.floor(Math.random() * 2 ** 32);

interface Props {
  block: SoundsBlock;
  meaning: (w: SoundWord) => string;
}

// A round of heard words: which question it is at, how many were right the first time, and a new round at the end.
// Every question says its word when it comes up.
function useRound<Q>(make: () => Q[], said: (q: Q) => string, blockId: string) {
  const [questions, setQuestions] = useState(make);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const question = questions[at] as Q | undefined;
  const word = question && said(question);
  const say = () => {
    if (word) playLetterSound(wordKey(word));
  };
  useEffect(() => {
    if (word) playLetterSound(wordKey(word));
  }, [at, questions, word]);
  return {
    question,
    say,
    at,
    right,
    total: questions.length,
    next: () => setAt(at + 1),
    gotRight: () => {
      setRight(right + 1);
      awardXp('grammar', `${blockId}:${word}`).catch(() => undefined);
    },
    again: () => {
      setQuestions(make());
      setAt(0);
      setRight(0);
    },
  };
}

function RoundHead({ text, round }: { text: string; round: { at: number; total: number; say: () => void } }) {
  const colors = Colors[useTheme().theme];
  return (
    <>
      <View style={styles.head}>
        <Text style={[styles.text, styles.grow, { color: colors.text }]}>{text}</Text>
        <Text style={[styles.text, { color: colors.textMuted }]}>{`${round.at + 1} / ${round.total}`}</Text>
      </View>
      <SpeakButton testID="sound-play" playing={false} label={t().grammar.dictationPlay} onPress={round.say} style={styles.play} iconStyle={styles.word} labelStyle={[styles.text, { color: colors.text }]} />
    </>
  );
}

function RoundEnd({ round }: { round: { right: number; total: number; again: () => void } }) {
  const colors = Colors[useTheme().theme];
  const s = t().grammar;
  return (
    <>
      <Text testID="sound-score" style={[styles.word, { color: colors.text }]}>{s.soundsScore(round.right, round.total)}</Text>
      <ActionButton
        testID="sound-again"
        label={s.soundsAgain}
        onPress={round.again}
        fill="a"
        classicStyle={[styles.button, { backgroundColor: colors.tint }]}
        classicTextStyle={[styles.buttonText, { color: colors.onTint }]}
      />
    </>
  );
}

// Two words that differ in one sound: hear one, pick it.
export function SoundPairs({ block, meaning }: Props) {
  const colors = Colors[useTheme().theme];
  const [picked, setPicked] = useState<string | null>(null);
  const round = useRound(
    () =>
      shuffleArray(block.duels, seed())
        .slice(0, PAIR_ROUND)
        .map((duel) => ({ options: shuffleArray(duel, seed()), said: duel[Math.random() < 0.5 ? 0 : 1] })),
    (q) => q.said.word,
    block.id,
  );
  const { question } = round;
  if (!question) return <RoundEnd round={round} />;
  const { options, said } = question;
  const pick = (word: string) => {
    if (picked !== null) return;
    setPicked(word);
    if (word === said.word) round.gotRight();
  };
  return (
    <>
      <RoundHead text={t().grammar.soundsQuestion} round={round} />
      <ChipRow>
        {options.map((o) => (
          <LessonChip key={o.word} testID={`sound-option-${o.word}`} label={o.word} selected={picked === o.word} onPress={() => pick(o.word)} />
        ))}
      </ChipRow>
      {picked !== null ? (
        <>
          <Text testID="sound-result" accessibilityLiveRegion="polite" style={[styles.text, { color: colors.text }]}>
            {`${picked === said.word ? '✓' : '✗'} ${said.word}: ${meaning(said)}`}
          </Text>
          {options.filter((o) => o !== said).map((o) => (
            <Text key={o.word} style={[styles.text, { color: colors.textMuted }]}>{`${o.word}: ${meaning(o)}`}</Text>
          ))}
          <InlineAction
            tone="next"
            testID="sound-next"
            onPress={() => {
              setPicked(null);
              round.next();
            }}
          />
        </>
      ) : null}
    </>
  );
}

// Hear a word and put it together from its letters, with a few letters too many. A wrong word can be mended.
export function SoundBuild({ block, meaning }: Props) {
  const colors = Colors[useTheme().theme];
  const s = t().grammar;
  // the places in `tiles` that are used, in the order of the word
  const [placed, setPlaced] = useState<number[]>([]);
  const [missed, setMissed] = useState(false);
  const round = useRound(
    () =>
      shuffleArray(block.words, seed())
        .slice(0, BUILD_ROUND)
        .map((word) => {
          const others = Object.keys(block.ipa).filter((l) => !word.parts.includes(l));
          return { word, tiles: shuffleArray([...word.parts, ...shuffleArray(others, seed()).slice(0, EXTRA_LETTERS)], seed()) };
        }),
    (q) => q.word.word,
    block.id,
  );
  const { question } = round;
  if (!question) return <RoundEnd round={round} />;
  const { word, tiles } = question;
  const full = placed.length === word.parts.length;
  const done = full && placed.every((tile, i) => tiles[tile] === word.parts[i]);
  const put = (tile: number) => {
    if (full) return;
    const now = [...placed, tile];
    setPlaced(now);
    if (now.length < word.parts.length) {
      playLetterSound(letterKey(tiles[tile]));
      return;
    }
    round.say();
    if (now.some((n, i) => tiles[n] !== word.parts[i])) setMissed(true);
    else if (!missed) round.gotRight();
  };
  return (
    <>
      <RoundHead text={s.soundsBuild} round={round} />
      <ChipRow>
        {word.parts.map((_, i) => (
          <SoundTile
            key={i}
            testID={`sound-slot-${i}`}
            letter={tiles[placed[i]] ?? ''}
            empty={i >= placed.length}
            selected={done}
            onPress={() => (done ? playLetterSound(letterKey(word.parts[i])) : setPlaced(placed.filter((_p, n) => n !== i)))}
          />
        ))}
      </ChipRow>
      {done ? (
        <>
          <Text testID="sound-result" accessibilityLiveRegion="polite" style={[styles.text, { color: colors.text }]}>{`✓ ${word.word}: ${meaning(word)}`}</Text>
          <InlineAction
            tone="next"
            testID="sound-next"
            onPress={() => {
              setPlaced([]);
              setMissed(false);
              round.next();
            }}
          />
        </>
      ) : (
        <>
          {full ? <Text testID="sound-result" accessibilityLiveRegion="polite" style={[styles.text, { color: colors.text }]}>{`✗ ${s.soundsBuildWrong}`}</Text> : null}
          <ChipRow>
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
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  text: { fontSize: fontSize.md },
  word: { fontSize: fontSize.lg },
  play: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: tapTarget, alignSelf: 'flex-start' },
  button: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
