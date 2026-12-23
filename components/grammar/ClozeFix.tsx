import { Fragment } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/KText';

import { GlossRuns } from '@/components/grammar/LessonGloss';
import Colors from '@/constants/Colors';
import { useGrammarColors } from '@/lib/grammarColors';
import { clozeParts } from '@/lib/grammar/typedKinds';
import { useTheme } from '@/lib/ThemeContext';

// The open cloze of set words after a wrong answer (FB866): the sentence once, the learner's wrong word struck through and the
// right word after it in red. No letter comparison (AnswerCompare): por is not a misspelt para.
export default function ClozeFix({ text, answers, typed, right }: { text: string; answers: string[]; typed: string[]; right: boolean[] }) {
  const g = useGrammarColors();
  const { theme } = useTheme();
  const red = g.extra?.danger ?? Colors[theme].danger;
  return (
    <Text testID="cloze-fix" style={[styles.line, { color: g.ink }]}>
      {clozeParts(text).map((piece, i) => (
        <Fragment key={i}>
          <GlossRuns text={piece} />
          {i >= answers.length ? null : right[i] ? (
            <GlossRuns text={answers[i]} />
          ) : (
            <>
              <Text testID={`cloze-fix-typed-${i}`} style={{ color: g.mu, textDecorationLine: 'line-through' }}>{typed[i].trim()}</Text>
              {' '}
              <Text testID={`cloze-fix-right-${i}`} style={{ color: red }}>{answers[i]}</Text>
            </>
          )}
        </Fragment>
      ))}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: 20, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
});
