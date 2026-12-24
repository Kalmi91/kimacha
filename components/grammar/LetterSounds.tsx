import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import { ChipRow, LessonChip } from '@/components/grammar/LessonChip';
import { SoundBuild, SoundPairs } from '@/components/grammar/SoundRounds';
import SoundTile from '@/components/grammar/SoundTile';
import InlineAction from '@/components/learn/InlineAction';
import SpeakButton from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, radius, spacing, tapTarget } from '@/constants/Theme';
import type { ContentLang, LessonBlock, SoundWord } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { letterKey, playLetterSound, stopLetterSound, wordKey } from '@/lib/letterSound';
import { useTheme } from '@/lib/ThemeContext';

export type SoundsBlock = Extract<LessonBlock, { kind: 'sounds' }>;

interface PartProps {
  block: SoundsBlock;
  meaning: (w: SoundWord) => string;
}

// The letter sounds of Hungarian for a beginner, in four short parts: the sound of each letter of a word, the letters that are
// easy to mix up, telling two similar words apart by ear, and building a heard word from letters.
export default function LetterSounds({ block, contentLang }: { block: SoundsBlock; contentLang: ContentLang }) {
  const [part, setPart] = useState(0);
  useEffect(() => stopLetterSound, []);
  const Part = [WordLetters, HardLetters, SoundPairs, SoundBuild][part];
  return (
    <Card classicStyle={styles.card} boxStyle={styles.gap}>
      <ChipRow>
        {t().grammar.soundsTabs.map((label, i) => (
          <LessonChip key={label} testID={`sound-part-${i + 1}`} label={`${i + 1}. ${label}`} selected={part === i} onPress={() => setPart(i)} />
        ))}
      </ChipRow>
      <Part block={block} meaning={(w) => w.tr[contentLang] ?? w.tr.en} />
    </Card>
  );
}

function WordRow({ word, meaning }: { word: SoundWord; meaning: PartProps['meaning'] }) {
  const colors = Colors[useTheme().theme];
  return (
    <View style={styles.row}>
      <SpeakButton testID="sound-word" playing={false} label={word.word} onPress={() => playLetterSound(wordKey(word.word))} style={styles.play} iconStyle={styles.word} labelStyle={[styles.word, { color: colors.text }]} />
      <Text style={[styles.text, { color: colors.textMuted }]}>{meaning(word)}</Text>
    </View>
  );
}

function WordLetters({ block, meaning }: PartProps) {
  const colors = Colors[useTheme().theme];
  const [at, setAt] = useState(0);
  const [tapped, setTapped] = useState<number | null>(null);
  const word = block.words[at];
  return (
    <>
      <View style={styles.row}>
        <Text style={[styles.text, styles.grow, { color: colors.text }]}>{t().grammar.soundsTap}</Text>
        <Text style={[styles.text, { color: colors.textMuted }]}>{`${at + 1} / ${block.words.length}`}</Text>
      </View>
      <ChipRow>
        {word.parts.map((letter, i) => (
          <SoundTile
            key={i}
            testID={`sound-letter-${letter}`}
            letter={letter}
            ipa={block.ipa[letter]}
            selected={tapped === i}
            onPress={() => {
              setTapped(i);
              playLetterSound(letterKey(letter));
            }}
          />
        ))}
      </ChipRow>
      <WordRow word={word} meaning={meaning} />
      <InlineAction
        tone="next"
        testID="sound-next"
        onPress={() => {
          setTapped(null);
          setAt((at + 1) % block.words.length);
        }}
      />
    </>
  );
}

function HardLetters({ block, meaning }: PartProps) {
  const colors = Colors[useTheme().theme];
  const [tapped, setTapped] = useState(block.groups[0][0]);
  return (
    <>
      <Text style={[styles.text, { color: colors.text }]}>{t().grammar.soundsHard}</Text>
      {block.groups.map((group, i) => (
        <View key={i} style={styles.gap}>
          <ChipRow>
            {group.map((l) => (
              <SoundTile
                key={l.letter}
                testID={`sound-letter-${l.letter}`}
                letter={l.letter}
                ipa={block.ipa[l.letter]}
                selected={tapped === l}
                onPress={() => {
                  setTapped(l);
                  playLetterSound(letterKey(l.letter));
                }}
              />
            ))}
          </ChipRow>
          {group.includes(tapped) ? <WordRow word={tapped} meaning={meaning} /> : null}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  text: { fontSize: fontSize.md },
  word: { fontSize: fontSize.lg },
  play: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: tapTarget },
});
