import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import MistypedButton, { mistypedDock } from '@/components/grammar/MistypedButton';
import { Text } from '@/components/KText';
import { useDockedAction } from '@/components/learn/DockSlot';
import InlineAction from '@/components/learn/InlineAction';
import Colors, { isDarkTheme } from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { markColorsFor } from '@/lib/grammar/a2Colors';
import { type Tense } from '@/lib/grammar/lessonPractice';
import { splitMarks } from '@/lib/grammar/practiceText';
import { useTheme } from '@/lib/ThemeContext';

// The shared pieces of the practice screens of the lesson "Preterite or imperfect?": the two tense colours (the skin's own
// colours: preterite = its first colour (pink in Night, as in the draft), imperfect = its second), a sentence whose `*marked*` verb takes the tense colour,
// the F translation toggle, and the Check / Next bar (docked above the keyboard, an inline button without a dock host).

export function usePracticeColors() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const tense = (x: Tense): string => (x === 0 ? g.a : g.b);
  const onTense = (x: Tense): string => (x === 0 ? g.onA : g.onB);
  // the six mark colours of the A2 lesson texts (lib/grammar/a2Colors.ts)
  const marks = markColorsFor(g, isDarkTheme(theme));
  return { g, colors, tense, onTense, marks };
}

/**
 * A sentence with `*marked*` words. `markColor` undefined = the marks are dropped and the text stays plain (before the answer).
 * `blank` replaces `___` (the gap), as a node or a string.
 */
export function RichText({
  text,
  markColor,
  blank,
  style,
  markStyle,
  testID,
}: {
  text: string;
  markColor?: string;
  blank?: ReactNode;
  style?: StyleProp<TextStyle>;
  markStyle?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const { g } = usePracticeColors();
  const body = (s: string, key: string) => {
    if (blank === undefined || !s.includes('___')) return s;
    const parts = s.split('___');
    return parts.flatMap((p, j) => (j < parts.length - 1 ? [p, <Text key={`${key}-${j}`}>{blank}</Text>] : [p]));
  };
  return (
    <Text testID={testID} style={[{ color: g.text }, style]}>
      {splitMarks(text).map((seg, i) =>
        seg.mark && markColor ? (
          <Text key={i} style={[{ color: markColor, fontWeight: '700' }, markStyle]}>
            {body(seg.text, `m${i}`)}
          </Text>
        ) : (
          <Text key={i}>{body(seg.text, `p${i}`)}</Text>
        ),
      )}
    </Text>
  );
}

/** The F button: shows or hides the translation of the sentence. */
export function FButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const { g, colors } = usePracticeColors();
  return (
    <Pressable
      testID="practice-f"
      accessibilityRole="button"
      accessibilityLabel={t().grammar.showTranslation}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.f, { borderColor: g.a, backgroundColor: on ? g.a : colors.card }]}
    >
      <Text style={{ color: on ? g.onA : g.a, fontWeight: '700' }}>F</Text>
    </Pressable>
  );
}

/** The sentence card of an exercise. */
export function SentenceCard({ children }: { children: ReactNode }) {
  const { g, colors } = usePracticeColors();
  return <View style={[styles.card, { backgroundColor: g.paper, borderColor: colors.border }]}>{children}</View>;
}

/** The grey hint line above an exercise. */
export function Hint({ text }: { text: string }) {
  const { g } = usePracticeColors();
  return <Text style={[styles.hint, { color: g.mu }]}>{text}</Text>;
}

/**
 * The Check button before the answer (when the exercise has one) and Next after it, with "I mistyped" over Next after a wrong
 * typed answer. `inline` is the fallback button without a dock host, `spacer` leaves room under the content for the bar.
 */
export function usePracticeActions(spec: {
  answered: boolean;
  /** The exercise is answered by pressing Check (typed, order); the tap exercises have no button before the answer. */
  hasCheck: boolean;
  canCheck?: boolean;
  onCheck?: () => void;
  onNext: () => void;
  /** Set after a wrong typed answer: "I mistyped" counts the answer as right. */
  onMistyped?: () => void;
}) {
  const { docked, padBottom } = useDockedAction(
    !spec.answered
      ? spec.hasCheck
        ? { tone: 'check', testID: 'practice-check', disabled: !spec.canCheck, onPress: () => spec.onCheck?.() }
        : null
      : { tone: 'next', testID: 'practice-next', onPress: spec.onNext, secondary: mistypedDock(!!spec.onMistyped, () => spec.onMistyped?.()) },
  );
  let inline: ReactNode = null;
  if (!docked) {
    if (!spec.answered) {
      inline = spec.hasCheck ? <InlineAction tone="check" testID="practice-check" disabled={!spec.canCheck} onPress={() => spec.onCheck?.()} /> : null;
    } else {
      inline = (
        <View style={{ gap: 10 }}>
          {spec.onMistyped ? <MistypedButton onPress={spec.onMistyped} /> : null}
          <InlineAction tone="next" testID="practice-next" onPress={spec.onNext} />
        </View>
      );
    }
  }
  return { inline, spacer: docked ? <View style={{ height: padBottom }} /> : null };
}

const styles = StyleSheet.create({
  f: { width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 20, gap: 8 },
  hint: { fontSize: 14, fontWeight: '600' },
});
