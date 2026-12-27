import { Modal, Pressable, ScrollView, View, StyleSheet } from 'react-native';
import { Text } from '@/components/KText';
import { TitleText, themedSheetStyle } from '@/components/grammar/Themed';

import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { PCIC_VIEW_LEVELS, pcicItemsForLevel, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { levelDone, levelProgress } from '@/lib/pcicLevels';
import { levelName, splitBands, type PcicBand } from '@/lib/pcicBands';
import { localDateString } from '@/lib/usageStats';
import type { Sm2Card } from '@/lib/sm2';
import LevelRow from './LevelRow';
import ExamLevelRow from './exam/ExamLevelRow';
import PlacementEntry from './exam/PlacementEntry';
import { EXAM_LEVELS } from '@/lib/exam/types';
import type { ExamLevelStatus } from '@/lib/exam/unlock';
import { useWideDialog } from '@/lib/useWideLayout';
import { useModalInsets } from '@/lib/useModalInsets';

type ColorScheme = (typeof Colors)['light'];

type ExamRow = { status: ExamLevelStatus; onStart: () => void; onPractice: () => void; onGrammar: () => void };

// A sheet that slides up when the PCIC header chip is tapped,
// with five rows (A1-C1). Tapping a row -> the sheet closes and immediately gives
// the deck of the chosen level (index.tsx handleSelectLevel).
type Props = {
  visible: boolean;
  active: PcicLevel;
  // The part of the active level the learner is on, when the level is split (Hungarian A1 / A1+, lib/pcicBands.ts).
  activeBand?: PcicBand | null;
  cards: Sm2Card[];
  srsDay?: string;
  colors: ColorScheme;
  title: string;
  // For es→en it always offers A1,
  // even while it is still empty (like the level step in app/onboarding.tsx), and the
  // labels appear in the UI language (not in the English of the data module).
  target: PcicTarget;
  // the exam row under a level; only levels that have an exam
  // get one (lib/exam/types.ts EXAM_LEVELS). A single row
  // or one per level (A1-B2, C1 has no exam yet); each row appears under its own level (`status.level`).
  exam?: ExamRow | ExamRow[];
  // a visible button to the adaptive placement test above the level rows.
  onPlacement?: () => void;
  // FB699: today's new-word batch is done; the active level's row is green only then (or if it has no new cards left).
  dayDone?: boolean;
  // `band` comes only from the two rows of a split level.
  onSelect: (level: PcicLevel, band?: PcicBand) => void;
  onClose: () => void;
};

export default function LevelPickerSheet({ visible, active, activeBand, cards, srsDay, colors, title, exam, onPlacement, dayDone = true, onSelect, onClose }: Props) {
  const s = t();
  const today = srsDay ?? localDateString();
  const g = useGrammarColors();
  const dialog = useWideDialog();
  const modalInsets = useModalInsets();
  const levelLabels: Partial<Record<PcicLevel, string>> = {
    A1: s.pcic.levelBeginner,
    A2: s.pcic.levelElementary,
    B1: s.pcic.levelIntermediate,
    B2: s.pcic.levelUpperIntermediate,
    C1: s.pcic.levelAdvanced,
  };
  // If a level has no data or no English translation, do not offer it;
  // es→en uses the same filter too (A1 + A2 have data).
  const levels: PcicLevel[] = PCIC_VIEW_LEVELS.filter((lvl) => pcicItemsForLevel(lvl).length > 0);
  const examRows: ExamRow[] = exam ? (Array.isArray(exam) ? exam : [exam]) : [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.overlay, dialog.overlay]} onPress={onClose}>
        {/* The sheet content swallows the tap with its own Pressable so that the
            empty area between the rows does not close the sheet (as the overlay would). */}
        <Pressable style={[styles.sheet, { backgroundColor: colors.card }, themedSheetStyle(g), modalInsets.sheet(32), dialog.box]} onPress={() => {}}>
          <TitleText variant="title" style={[styles.title, { color: colors.text }]}>{title}</TitleText>
          {/* five levels + four exam rows do not fit on a short phone, so the rows are scrollable
              (the title stays on top, the sheet is at most 90% of the screen). */}
          <ScrollView showsVerticalScrollIndicator={false}>
          {onPlacement && <PlacementEntry onPress={onPlacement} />}
          {levels.map((lvl) => {
            const ids = pcicItemsForLevel(lvl).map((i) => i.id);
            const total = ids.length;
            const { introduced } = levelProgress(cards, lvl, total);
            const bands = splitBands(ids);
            const examRow = examRows.find((row) => row.status.level === lvl && EXAM_LEVELS.includes(row.status.level));
            return (
              <View key={lvl}>
                {bands ? (
                  // A split level: a row for each part, measured against its own cards.
                  (['easy', 'plus'] as const).map((band) => {
                    const members = new Set(bands[band]);
                    const own = cards.filter((c) => members.has(c.itemId));
                    const count = levelProgress(own, lvl, members.size).introduced;
                    const isActive = lvl === active && band === (activeBand ?? 'easy');
                    return (
                      <LevelRow
                        key={band}
                        level={lvl}
                        name={levelName(lvl, band)}
                        label={band === 'plus' ? s.pcic.levelBeginnerPlus : (levelLabels[lvl] ?? lvl)}
                        introduced={count}
                        total={members.size}
                        active={isActive}
                        done={levelDone(own, lvl, today) && (!isActive || dayDone || count >= members.size)}
                        colors={colors}
                        onPress={() => onSelect(lvl, band)}
                      />
                    );
                  })
                ) : (
                  <LevelRow
                    level={lvl}
                    label={levelLabels[lvl] ?? lvl}
                    introduced={introduced}
                    total={total}
                    active={lvl === active}
                    done={levelDone(cards, lvl, today) && (lvl !== active || dayDone || introduced >= total)}
                    colors={colors}
                    onPress={() => onSelect(lvl)}
                  />
                )}
                {examRow && (
                  <ExamLevelRow
                    status={examRow.status}
                    colors={colors}
                    onStart={examRow.onStart}
                    onPractice={examRow.onPractice}
                    onGrammar={examRow.onGrammar}
                  />
                )}
                {total === 0 && (
                  <Text style={[styles.noWordsYet, { color: colors.tabIconDefault }]}>{s.wordList.empty}</Text>
                )}
              </View>
            );
          })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    maxHeight: '90%',
  },
  // brutalist sheet: corner 0, 2.5 px ink line on top.
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
  },
  // "no words yet" row under the empty A1 (es→en,
  // until the English word list is ready), like the level step in app/onboarding.tsx.
  noWordsYet: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: -4,
    marginBottom: 10,
  },
});
