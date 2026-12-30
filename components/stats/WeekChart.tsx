import { useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/KText';
import SlantFill from '@/components/SlantFill';
import { Card } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { PcicTarget } from '@/data/pcic';
import { currentLanguage, t } from '@/lib/i18n';
import { mixColor } from '@/lib/mixColor';
import { SOURCES, chartLook, sourcesFor, type ChartDay, type ChartForm, type Source } from '@/lib/stats/weekChart';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// The last 7 days, every source of the minutes in its own colour, drawn in the form of the look (lib/stats/weekChart.ts). The
// numbers are not written out: a tap on a day opens them. What was not done has an empty, outlined mark, and what was not done all
// week is offered under the chart.

interface Props {
  days: ChartDay[];
  target: PcicTarget;
  onOpen: (source: Source) => void;
}

const PLOT = 150;
const RING = 68;

export default function WeekChart({ days, target, onOpen }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { skin, mode } = useSkin();
  const s = t();
  const [picked, setPicked] = useState<string | null>(null);

  const { form, colors: fills } = chartLook(skin.look, mode);
  const names: Record<Source, string> = {
    words: s.tabs.pcic, grammar: s.tabs.grammar, sentences: s.tabs.sentences, listening: s.tabs.listening, speaking: s.tabs.speak,
  };
  const sources = sourcesFor(target).map((source) => {
    const i = SOURCES.indexOf(source);
    return { source, i, name: names[source], fill: fills[i] };
  });
  // without any counted source there is nothing to compare with (the minutes may be older than the counting)
  const counted = days.some((d) => d.total > d.other);
  const missedAllWeek = counted ? sources.filter(({ i }) => days.every((d) => d.parts[i] === 0)) : [];
  const paint: Paint = {
    marks: sources,
    maxTotal: Math.max(1, ...days.map((d) => d.total)),
    maxPart: Math.max(1, ...days.flatMap((d) => d.parts)),
    faint: mixColor(colors.textMuted, colors.card, 0.75),
    edge: mode === 'light' ? colors.text : null,
    glass: mixColor(colors.text, colors.card, 0.1),
    stem: colors.border,
    ground: colors.card,
  };
  const Form = FORMS[form];
  const weekday = (date: string, weekdayStyle: 'short' | 'long') => new Date(`${date}T00:00:00`).toLocaleDateString(currentLanguage(), { weekday: weekdayStyle });

  const at = days.findIndex((d) => d.date === picked);
  const day = at < 0 ? null : days[at];
  // the box opens on the other side of the chart, so the tapped day stays visible; the rings stand in two rows, 4 and 3
  const onLeft = form === 'rings' ? (at < 4 ? at < 2 : at < 6) : at < 4;

  return (
    <Card testID="week-chart" classicStyle={styles.card} boxStyle={styles.box} style={styles.outer}>
      <View style={styles.days}>
        {days.map((d) => (
          <Pressable
            key={d.date}
            testID={`week-chart-day-${d.date}`}
            accessibilityRole="button"
            accessibilityState={{ expanded: d.date === picked }}
            accessibilityLabel={`${weekday(d.date, 'long')}, ${s.stats.minutes(d.total)}`}
            onPress={() => setPicked(d.date === picked ? null : d.date)}
            style={[form === 'rings' ? styles.ringDay : styles.day, day && d !== day && styles.dim]}
          >
            <Form day={d} paint={paint} />
            <Text style={[styles.total, { color: d.total ? colors.text : colors.textMuted }]}>{d.total}</Text>
            <Text style={[styles.label, { color: colors.textMuted }]}>{weekday(d.date, 'short').slice(0, 3)}</Text>
          </Pressable>
        ))}
      </View>
      {day && (
        <Pressable
          testID="week-chart-tip"
          accessibilityLiveRegion="polite"
          onPress={() => setPicked(null)}
          style={[styles.tip, onLeft ? styles.tipRight : styles.tipLeft, { backgroundColor: colors.background, borderColor: colors.text }, skin.shape.radius === 0 && styles.square]}
        >
          <Text style={[styles.tipTitle, { color: colors.text }]}>{`${weekday(day.date, 'long')}: ${s.stats.minutes(day.total)}`}</Text>
          {sources.map(({ source, i, name, fill }) => {
            const minutes = day.parts[i];
            return (
              <View key={source} testID={`week-chart-tip-${source}`} style={styles.tipRow}>
                <View style={[styles.swatch, minutes ? { backgroundColor: fill, borderColor: paint.edge ?? fill } : [styles.empty, { borderColor: colors.textMuted }]]} />
                <Text style={[styles.tipName, { color: minutes ? colors.text : colors.textMuted }]}>{name}</Text>
                <Text style={[styles.tipValue, { color: minutes ? colors.text : colors.textMuted }]}>{minutes ? s.stats.minutes(minutes) : s.stats.notDone}</Text>
              </View>
            );
          })}
          {day.other > 0 && (
            <View testID="week-chart-tip-other" style={styles.tipRow}>
              <View style={[styles.swatch, { backgroundColor: paint.faint, borderColor: paint.faint }]} />
              <Text style={[styles.tipName, { color: colors.text }]}>{s.stats.otherMinutes}</Text>
              <Text style={[styles.tipValue, { color: colors.text }]}>{s.stats.minutes(day.other)}</Text>
            </View>
          )}
        </Pressable>
      )}
      {missedAllWeek.length > 0 && (
        <View testID="week-chart-missed" style={styles.missed}>
          <Text style={[styles.missedText, { color: colors.text }]}>{s.stats.notYetThisWeek}</Text>
          {missedAllWeek.map(({ source, name, fill }) => (
            <Pressable
              key={source}
              testID={`week-chart-open-${source}`}
              accessibilityRole="button"
              onPress={() => onOpen(source)}
              style={[styles.chip, { borderColor: colors.textMuted }]}
            >
              <View style={[styles.swatch, { backgroundColor: fill, borderColor: paint.edge ?? fill }]} />
              <Text style={[styles.chipText, { color: colors.text }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}

type Paint = {
  marks: { source: Source; i: number; fill: string }[];
  maxTotal: number;
  maxPart: number;
  /** Other minutes and the outline of what was not done. */
  faint: string;
  /** The outline of a coloured mark; light looks need it, the yellows are pale on white. */
  edge: string | null;
  glass: string;
  stem: string;
  ground: string;
};
type FormProps = { day: ChartDay; paint: Paint };

const done = (day: ChartDay, paint: Paint) => paint.marks.filter(({ i }) => day.parts[i] > 0);

/** Under a stacked form: a small mark per source, filled when done, empty when not. */
function DoneRow({ day, paint }: FormProps) {
  return (
    <View style={styles.doneRow}>
      {paint.marks.map(({ source, i, fill }) => (
        <View key={source} style={[styles.doneMark, day.parts[i] ? { backgroundColor: fill, borderColor: paint.edge ?? fill } : { borderColor: paint.faint }]} />
      ))}
    </View>
  );
}

function Bars({ day, paint }: FormProps) {
  const height = (minutes: number) => Math.max(3, (minutes / paint.maxTotal) * (PLOT - 20));
  return (
    <>
      <View style={styles.stack}>
        {day.other > 0 && <View style={[styles.bar, { height: height(day.other), backgroundColor: paint.faint }]} />}
        {done(day, paint).reverse().map(({ source, i, fill }) => (
          <View key={source} style={[styles.bar, { height: height(day.parts[i]), backgroundColor: fill }, paint.edge !== null && { borderWidth: 1, borderColor: paint.edge }]} />
        ))}
      </View>
      <DoneRow day={day} paint={paint} />
    </>
  );
}

const BRICKS = 12;
function Bricks({ day, paint }: FormProps) {
  // one brick is 5 minutes, more only when the longest day would not fit; a started brick counts
  const unit = Math.max(5, Math.ceil(paint.maxTotal / (BRICKS - 5) / 5) * 5);
  const bricks = [
    ...done(day, paint).flatMap(({ source, i, fill }) => Array.from({ length: Math.ceil(day.parts[i] / unit) }, (_, n) => ({ key: `${source}${n}`, fill }))),
    ...Array.from({ length: Math.ceil(day.other / unit) }, (_, n) => ({ key: `other${n}`, fill: paint.faint })),
  ];
  return (
    <>
      <View style={styles.stack}>
        {bricks.reverse().map(({ key, fill }) => (
          <View key={key} style={styles.brick}>
            <SlantFill color={fill} edge={paint.edge ?? undefined} edgeWidth={1} cut={3} height={10} />
          </View>
        ))}
      </View>
      <DoneRow day={day} paint={paint} />
    </>
  );
}

function Jars({ day, paint }: FormProps) {
  const height = (minutes: number) => (minutes / paint.maxTotal) * (PLOT - 34);
  return (
    <>
      <View style={styles.stack}>
        <View style={[styles.lid, { backgroundColor: paint.stem, borderColor: paint.faint }]} />
        <View style={[styles.jar, { backgroundColor: paint.glass, borderColor: paint.faint }]}>
          {day.other > 0 && <View style={{ height: height(day.other), backgroundColor: paint.faint }} />}
          {done(day, paint).reverse().map(({ source, i, fill }) => (
            <View key={source} style={{ height: height(day.parts[i]), backgroundColor: fill }} />
          ))}
        </View>
      </View>
      <DoneRow day={day} paint={paint} />
    </>
  );
}

function Bubbles({ day, paint }: FormProps) {
  return (
    <View style={styles.bubbles}>
      {paint.marks.map(({ source, i, fill }) => {
        const minutes = day.parts[i];
        const size = minutes ? 9 + 19 * Math.sqrt(minutes / paint.maxPart) : 9;
        return (
          <View key={source} style={styles.bubbleRow}>
            <View style={[{ width: size, height: size, borderRadius: size / 2 }, minutes ? { backgroundColor: fill } : [styles.empty, { borderColor: paint.faint }]]} />
          </View>
        );
      })}
    </View>
  );
}

// The shortest stem keeps the lowest petals above the leaf.
const STEM = 36;
function Garden({ day, paint }: FormProps) {
  const stem = STEM + (day.total / paint.maxTotal) * (PLOT - STEM - 52);
  return (
    <View style={styles.garden}>
      <View style={[styles.stem, { height: stem, backgroundColor: paint.stem }]} />
      <View style={[styles.leaf, { backgroundColor: paint.stem }]} />
      <View style={[styles.flower, { bottom: stem }]}>
        {paint.marks.map(({ source, i, fill }) => {
          const minutes = day.parts[i];
          const length = minutes ? 13 + 6 * (minutes / paint.maxPart) : 12;
          const width = minutes ? 14 : 10;
          return (
            <View
              key={source}
              style={[
                { position: 'absolute', left: -width / 2, top: -length / 2, width, height: length, borderRadius: width / 2, transform: [{ rotate: `${i * 72}deg` }, { translateY: -(length / 2 + 4) }] },
                // an empty petal hides the stem behind it, but never a coloured one
                minutes ? { backgroundColor: fill, zIndex: 1 } : [styles.empty, { borderColor: paint.faint, backgroundColor: paint.ground }],
              ]}
            />
          );
        })}
        <View style={[styles.heart, { backgroundColor: paint.ground, borderColor: paint.stem }]} />
      </View>
    </View>
  );
}

// Five circles in one another, the words outermost: the longer, the thicker.
function Rings({ day, paint }: FormProps) {
  return (
    <View style={styles.rings}>
      {paint.marks.map(({ source, i, fill }) => {
        const minutes = day.parts[i];
        const size = RING - i * 13;
        const line: ViewStyle = minutes ? { borderWidth: 2 + 3.5 * (minutes / paint.maxPart), borderColor: fill } : { borderWidth: 1, borderStyle: 'dashed', borderColor: paint.faint };
        return <View key={source} style={[styles.ring, { left: (RING - size) / 2, top: (RING - size) / 2, width: size, height: size, borderRadius: size / 2 }, line]} />;
      })}
    </View>
  );
}

const FORMS: Record<ChartForm, (props: FormProps) => React.ReactElement> = { bars: Bars, bricks: Bricks, bubbles: Bubbles, garden: Garden, jars: Jars, rings: Rings };

const styles = StyleSheet.create({
  outer: { marginBottom: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.md },
  box: { padding: spacing.md },
  days: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  day: { width: '14.28%', alignItems: 'center' },
  ringDay: { width: '25%', alignItems: 'center', marginBottom: spacing.sm },
  dim: { opacity: 0.3 },
  total: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold, marginTop: spacing.xs },
  label: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  stack: { height: PLOT, justifyContent: 'flex-end', alignItems: 'center', gap: 2 },
  bar: { width: 28, borderRadius: 4 },
  brick: { width: 32, height: 10 },
  lid: { width: 26, height: 9, borderRadius: 3, borderWidth: 1 },
  jar: { width: 36, height: PLOT - 24, borderRadius: 10, borderWidth: 1.5, overflow: 'hidden', justifyContent: 'flex-end' },
  bubbles: { height: PLOT, justifyContent: 'space-between' },
  bubbleRow: { height: 28, alignItems: 'center', justifyContent: 'center' },
  garden: { height: PLOT, width: 1 },
  stem: { position: 'absolute', bottom: 0, left: -1.5, width: 3, borderRadius: 2 },
  leaf: { position: 'absolute', bottom: 6, left: 1, width: 13, height: 8, borderTopLeftRadius: 8, borderBottomRightRadius: 8 },
  flower: { position: 'absolute', left: 0, width: 0, height: 0 },
  heart: { position: 'absolute', left: -5, top: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 2, zIndex: 2 },
  rings: { width: RING, height: RING },
  ring: { position: 'absolute' },
  doneRow: { flexDirection: 'row', gap: 2, marginTop: spacing.xs },
  doneMark: { width: 6, height: 6, borderRadius: 3, borderWidth: 1 },
  empty: { borderWidth: 1, borderStyle: 'dashed' },
  tip: { position: 'absolute', top: spacing.sm, zIndex: 2, width: 190, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  square: { borderRadius: 0 },
  tipLeft: { left: spacing.sm },
  tipRight: { right: spacing.sm },
  tipTitle: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  tipName: { flex: 1, fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  tipValue: { fontSize: fontSize.xs, lineHeight: lineHeight.xs, fontWeight: fontWeight.bold },
  missed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  missedText: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  chip: { minHeight: tapTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.full },
  chipText: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
