import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { FButton, usePracticeColors } from '@/components/grammar/practice/parts';
import { Text } from '@/components/KText';
import { answerState } from '@/components/OptionTile';
import { t } from '@/lib/i18n';
import { exerciseOf, textOf, type ExerciseId, type LessonPractice, type PracticeMiss, type Tense } from '@/lib/grammar/lessonPractice';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { tenseInSentence } from '@/lib/grammar/practiceText';

// The pieces the 8 exercise views share: what the round hands a view, the feedback box and its lines, the translation row, and
// the styles.

export interface ViewCtx {
  practice: LessonPractice;
  contentLang: ContentLang;
  strict: boolean;
  seed: number;
  /** `helped`: the verb of a table cell was shown on request, so the cell comes back in the next round even when `ok`. */
  report: (ok: boolean, miss: PracticeMiss, spoken: string, helped?: boolean) => void;
  next: () => void;
  mistyped: () => void;
}

export const tenseName = (ctx: ViewCtx, x: Tense) => textOf(ctx.practice.page.tenseNames[x], ctx.contentLang);
export const hintOf = (ctx: ViewCtx, id: ExerciseId, key: string): string => {
  const h = exerciseOf(ctx.practice, id).hints?.[key];
  return h ? textOf(h, ctx.contentLang) : '';
};

export function Line({ children, big, em }: { children: ReactNode; big?: boolean; em?: boolean }) {
  const { g } = usePracticeColors();
  return <Text style={[styles.line, { color: g.text }, big && styles.big, em && styles.em]}>{children}</Text>;
}

/** "So: preterite." under the explanation of a tense item. */
export function So({ ctx, tense }: { ctx: ViewCtx; tense: Tense }) {
  return <>{` ${t().grammar.practice.so(tenseInSentence(tenseName(ctx, tense), ctx.contentLang))}`}</>;
}

export function TranslationRow({ text, show, onToggle }: { text: string; show: boolean; onToggle: () => void }) {
  const { g } = usePracticeColors();
  return (
    <View style={styles.trRow}>
      <Text testID="practice-translation" style={[styles.trText, { color: g.mu }]}>
        {show ? text : ''}
      </Text>
      <FButton on={show} onPress={onToggle} />
    </View>
  );
}

export function Options({ children }: { children: ReactNode }) {
  return <View style={styles.opts}>{children}</View>;
}

export const stateOf = (answered: boolean, i: number, right: number, picked: number | null) =>
  answerState(answered, i === right, i === picked);

export const styles = StyleSheet.create({
  stack: { gap: 12 },
  sentence: { fontSize: 20, lineHeight: 30, textAlign: 'center' },
  // beside the F button (44 wide, 12 away): the same room stays free on the left, so the text stands in the middle of the card
  besideF: { flex: 1, fontWeight: '600' },
  trRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingLeft: 56 },
  trText: { flexGrow: 1, flexShrink: 1, fontSize: 15, textAlign: 'center' },
  opts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  opts1: { gap: 12 },
  half: { flexBasis: '46%', flexGrow: 1 },
  line: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  big: { fontSize: 17, fontWeight: '600' },
  em: { fontStyle: 'italic' },
  ask: { fontSize: 16, fontWeight: '600', textAlign: 'center', marginVertical: 4 },
  acc: { fontSize: 14, textAlign: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  place: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, minHeight: 60, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', alignItems: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 14 },
  tile: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  hole: { borderWidth: 1, borderStyle: 'dashed' },
  cloze: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5, rowGap: 6 },
  clozeUnit: { flexDirection: 'row', alignItems: 'center', columnGap: 5 },
  clozeWord: { fontSize: 19, lineHeight: 30 },
  gap: { width: 112, height: 30, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 0, fontSize: 17 },
});
