import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { bestOn } from '@/constants/Skins';
import { t } from '@/lib/i18n';
import { useRightFill } from '@/components/rightFill';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, textOnFill } from '@/components/grammar/Brutal';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import DockedAction, { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { flawlessIds, freshProgress, tapTile, windowComplete, type MatchTile, type MatchWindow } from '@/lib/learn/a1Flow';

type ColorScheme = (typeof Colors)['light'];

type Props = {
  window: MatchWindow;
  colors: ColorScheme;
  /** The cards without a wrong attempt: the session moves them on. */
  onDone: (flawless: string[]) => void;
  /** Room taken under the window (One line's footer). */
  bottom?: number;
};

// The A1 matching window (Learn tab): 3 words the learner just marked "learned", each with its pair in the other
// language, plus 1-2 words without a pair. Tap one tile in each column (either first): a right pair locks, a wrong one
// shows the short wrong feedback and deselects. When every real pair is locked, "Continue" closes the window.
// The parent keys it per window (MatchWindow.key), so a rebuilt window starts clean.
export default function LearnMatchWindow({ window: win, colors, onDone, bottom = 0 }: Props) {
  const s = t();
  const g = useGrammarColors();
  const [progress, setProgress] = useState(freshProgress);
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const complete = windowComplete(win, progress);
  // The four looks: a matched tile is a right-answer tile (rightFill), else the skin's success colour.
  const right = useRightFill();
  const success = g.extra?.success ?? colors.success;
  const onSuccess = right ? right.ink : bestOn(success, [g.ink, g.bg]);

  const tile = (column: 'left' | 'right', item: MatchTile) => {
    const matched = item.hasPartner && progress.done.includes(item.itemId);
    const selected = progress.selected?.key === item.key;
    const wrong = progress.lastWrong?.[column] === item.key;
    const press = () => setProgress((p) => tapTile(win, p, column, item.key));
    if (g.brutal) {
      const fill = selected ? 'b' : 'paper';
      return (
        <BrutalBox
          key={item.key}
          testID={`match-tile-${item.key}`}
          fill={fill}
          dashed={wrong}
          boxStyle={[styles.brutalTile, matched ? (right?.style ?? { backgroundColor: success }) : null]}
          onPress={press}
          disabled={matched}
        >
          {matched ? right?.gradient : null}
          <Text style={[styles.tileText, { color: matched ? onSuccess : textOnFill(g, fill) }]}>{matched ? `${item.text} ✓` : item.text}</Text>
        </BrutalBox>
      );
    }
    const bg = matched ? success + '22' : wrong ? colors.danger + '22' : selected ? colors.tint + '22' : colors.card;
    const border = matched ? success : wrong ? colors.danger : selected ? colors.tint : colors.tabIconDefault;
    return (
      <Pressable
        key={item.key}
        testID={`match-tile-${item.key}`}
        accessibilityRole="button"
        disabled={matched}
        onPress={press}
        style={[styles.tile, { backgroundColor: bg, borderColor: border }]}
      >
        <Text style={[styles.tileText, { color: matched ? success : colors.text }]}>{matched ? `${item.text} ✓` : item.text}</Text>
      </Pressable>
    );
  };

  return (
    <>
      <ScrollView testID="learn-match-window" contentContainerStyle={[styles.scroll, { paddingBottom: (complete ? dockH + 16 : 24) + bottom }]}>
        <Text style={[styles.hint, { color: colors.tabIconDefault }]}>{s.pcic.matchHint}</Text>
        <View style={styles.columns}>
          <View style={styles.column}>{win.left.map((item) => tile('left', item))}</View>
          <View style={styles.column}>{win.right.map((item) => tile('right', item))}</View>
        </View>
        {progress.lastWrong ? <AnswerFeedbackBox beside testID="match-wrong" correct={false} badgeLabel={s.games.wrongFeedback} /> : null}
      </ScrollView>
      {complete ? (
        <DockedAction testID="match-continue" label={s.pcic.matchContinue} tone="next" onPress={() => onDone(flawlessIds(win, progress))} bottom={bottom} colors={colors} onHeight={setDockH} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12 },
  hint: { fontSize: 14, textAlign: 'center' },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 10 },
  tile: { minHeight: 52, borderRadius: 12, borderWidth: 2, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  brutalTile: { minHeight: 44, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
});
