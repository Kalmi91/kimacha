import { useMemo, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { themedDockPad } from '@/components/grammar/Brutal';
import { styles as topicStyles } from '@/components/grammar/GrammarTopic.styles';
import { accentColor } from '@/components/grammar/Themed';
import { A2TableBlock } from '@/components/grammar/practice/A2Tables';
import { MarkupText } from '@/components/grammar/practice/a2Text';
import { ExerciseButton, LessonBar } from '@/components/grammar/practice/PracticeLesson';
import { Card, Chips, SectionTitle } from '@/components/grammar/practice/PracticeSections';
import { usePracticeColors } from '@/components/grammar/practice/parts';
import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import XpChip from '@/components/XpChip';
import { textOn } from '@/lib/contrast';
import { t } from '@/lib/i18n';
import { plainMarkup } from '@/lib/grammar/a2Markup';
import { legacyKindsOf, type A2Word } from '@/lib/grammar/a2Practice';
import {
  exerciseBestShare,
  exerciseShare,
  progressFromRows,
  rightFromRows,
  textOf,
  type LessonPractice,
  type RoundKind,
} from '@/lib/grammar/lessonPractice';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { getScrollY, setScrollY } from '@/lib/grammar/scrollMemory';
import { topicLessonPercent } from '@/lib/grammar/lessonScore';
import type { ProgressRow } from '@/lib/grammar/useGrammarTopic';

// The lesson page of the 24 A2 lessons, in the order of the approved draft: title row and bar, the subtitle, The rules, When to
// use it, Similar but a different meaning, Spain and Latin America (only when the lesson has such lines), The forms with a
// practice button under each table, the lesson test button and the exercise buttons (grey, filled pink to blue by the share done).

const wordOf = (w: A2Word, lang: ContentLang): string => (w.label ? textOf(w.label, lang) : w.word);

/** The chips of a list of words and the sentence of the chosen one. */
function WordsCard({ title, color, items, lang, id }: { title: string; color: string; items: A2Word[]; lang: ContentLang; id: string }) {
  const { g } = usePracticeColors();
  const [sel, setSel] = useState(0);
  const w = items[sel];
  return (
    <Card>
      <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{title}</Text>
      <Chips id={id} labels={items.map((x) => plainMarkup(wordOf(x, lang)))} sel={sel} onSel={setSel} color={color} onColor={textOn(color, g.ink, g.bg)} />
      <View testID={`practice-say-${id}`} style={[styles.say, { borderTopColor: g.mu }]} accessibilityLiveRegion="polite">
        <MarkupText text={w.example} style={styles.big} />
        <Text style={{ color: g.mu }}>{textOf(w.tr, lang)}</Text>
        <MarkupText text={`${wordOf(w, lang)} = ${textOf(w.gloss, lang)}`} color={g.mu} />
        {w.note ? <MarkupText text={textOf(w.note, lang)} color={g.mu} /> : null}
      </View>
    </Card>
  );
}

function MixCard({ pairs, lang, color }: { pairs: [A2Word, A2Word][]; lang: ContentLang; color: string }) {
  const { g } = usePracticeColors();
  const [sel, setSel] = useState(0);
  const side = (w: A2Word, k: number) => (
    <View key={k} style={styles.col}>
      <MarkupText text={w.word} style={styles.mixWord} />
      <Text style={{ color: g.text }}>{textOf(w.gloss, lang)}</Text>
      <Text style={[styles.small, { color: g.mu }]}>{w.example}</Text>
      <Text style={[styles.small, { color: g.mu }]}>{textOf(w.tr, lang)}</Text>
    </View>
  );
  const [left, right] = pairs[sel];
  return (
    <Card>
      <Chips
        id="mix"
        labels={pairs.map(([a, b]) => `${plainMarkup(a.word)} / ${plainMarkup(b.word)}`)}
        sel={sel}
        onSel={setSel}
        color={color}
        onColor={textOn(color, g.ink, g.bg)}
      />
      <View testID="practice-mix" style={[styles.two, { borderTopColor: g.mu }]}>
        {side(left, 0)}
        {side(right, 1)}
      </View>
    </Card>
  );
}

export default function A2Lesson({
  practice,
  topicId,
  contentLang,
  learnedLang,
  header,
  progressRows,
  speaking,
  onToggleSpeech,
  scrollRef,
  testBlock,
  onStart,
}: {
  practice: LessonPractice;
  topicId: string;
  contentLang: ContentLang;
  /** The learned language: the bar shows the course list's % of the lesson. */
  learnedLang: string;
  /** The title row: back button, title, level. */
  header: ReactElement;
  progressRows: ProgressRow[];
  speaking: boolean;
  onToggleSpeech: () => void;
  scrollRef: RefObject<ScrollView | null>;
  /** The lesson test button and its note (the lesson page's own, with its unlock rule). */
  testBlock: ReactNode;
  onStart: (kind: RoundKind) => void;
}) {
  const { g, colors, marks } = usePracticeColors();
  const s = t();
  const a2 = practice.a2!;
  const progress = useMemo(() => progressFromRows(progressRows, practice), [progressRows, practice]);
  const pct = topicLessonPercent(progressRows, learnedLang, topicId) ?? 0;
  const accentText = accentColor(g, colors.tintText);
  const lessonColor = marks[a2.color];
  return (
    <View style={[topicStyles.container, { backgroundColor: colors.background }]}>
      {/* sticky: the title row and the bar stay above the scrolling lesson */}
      {header}
      <LessonBar pct={pct} />
      <ScrollView
        ref={scrollRef}
        testID="a2-lesson-scroll"
        contentContainerStyle={[styles.body, themedDockPad(g)]}
        onScroll={(e) => setScrollY(topicId, e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={100}
        onContentSizeChange={() => scrollRef.current?.scrollTo({ y: getScrollY(topicId), animated: false })}
      >
        <View testID="lesson-reading-xp">
          <XpChip />
        </View>
        <Text testID="a2-sub" style={{ color: g.mu, fontSize: 14 }}>
          {textOf(a2.sub, contentLang)}
        </Text>

        <SectionTitle>{s.grammar.a2.rules}</SectionTitle>
        <SpeakButton
          testID="speakToggle"
          speaking={speaking}
          style={topicStyles.readRow}
          brutalStyle={topicStyles.readRowBrutal}
          iconStyle={topicStyles.speak}
          labelStyle={[topicStyles.readLabel, { color: accentText }]}
          label={s.grammar.readAloud}
          onPress={onToggleSpeech}
          hitSlop={10}
        />
        {a2.rules.map((r, i) => (
          <Card key={i} stripe={marks[r.color]}>
            <Text style={{ color: marks[r.color], fontSize: 18, fontWeight: '700' }}>{textOf(r.title, contentLang)}</Text>
            {r.points.map((p, k) => (
              <MarkupText key={k} text={`• ${textOf(p, contentLang)}`} style={styles.point} />
            ))}
          </Card>
        ))}

        <SectionTitle>{s.grammar.a2.when}</SectionTitle>
        <Text style={[styles.hint, { color: g.mu }]}>{s.grammar.a2.whenHint}</Text>
        {a2.words.map((grp, i) => (
          <WordsCard key={i} id={`words-${i}`} title={textOf(grp.title, contentLang)} color={marks[grp.color]} items={grp.items} lang={contentLang} />
        ))}

        <SectionTitle>{s.grammar.a2.mix}</SectionTitle>
        <MixCard pairs={a2.mix} lang={contentLang} color={lessonColor} />

        {a2.diff.length > 0 ? (
          <>
            <SectionTitle>{s.grammar.a2.diff}</SectionTitle>
            <Card>
              {a2.diff.map((d, i) => (
                <View key={i} testID={`practice-diff-${i}`} style={[styles.diff, i > 0 ? { borderTopColor: g.mu, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 } : null]}>
                  <Text style={{ color: g.mu, fontSize: 14 }}>{textOf(d.meaning, contentLang)}</Text>
                  <MarkupText text={d.spain} flagsRight style={styles.diffLine} />
                  <MarkupText text={d.latam} flagsRight style={styles.diffLine} />
                  {d.note ? <MarkupText text={textOf(d.note, contentLang)} color={g.mu} style={styles.small} /> : null}
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <SectionTitle>{s.grammar.a2.forms}</SectionTitle>
        {a2.tables.map((tb, i) => (
          <A2TableBlock
            key={tb.id}
            table={tb}
            index={i}
            lang={contentLang}
            color={lessonColor}
            done={rightFromRows(progressRows, topicId, tb.id as RoundKind, new Set(tb.cells.map((c) => c.id))).size}
            onPractice={onStart}
          />
        ))}

        <View style={styles.practice}>
          {testBlock}
          {practice.exercises.map((e, i) => (
            <ExerciseButton
              key={e.id}
              id={e.id}
              label={textOf(e.title, contentLang)}
              share={exerciseBestShare(progressRows, topicId, e.id, legacyKindsOf(e.id, practice.legacyKinds ?? []), exerciseShare(e.items, progress[e.id]))}
              first={i === 0}
              onPress={() => onStart(e.id)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 56, gap: 10 },
  hint: { fontSize: 14, marginBottom: 2 },
  point: { fontSize: 16, lineHeight: 24 },
  big: { fontSize: 18, lineHeight: 28 },
  small: { fontSize: 14 },
  say: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 2, minHeight: 76 },
  two: { flexDirection: 'row', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  col: { flex: 1, gap: 2 },
  mixWord: { fontSize: 20, lineHeight: 25, fontWeight: '700' },
  diff: { gap: 4 },
  diffLine: { fontSize: 18 },
  practice: { gap: 14, marginTop: 24 },
});
