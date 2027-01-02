import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import DoneBadge from '@/components/DoneBadge';
import { Text } from '@/components/KText';
import { BrutalBox, radiusStyle, textOnFill } from '@/components/grammar/Brutal';
import { ActionButton, ProgressBar, TitleText } from '@/components/grammar/Themed';
import CalendarReminder from '@/components/learn/CalendarReminder';
import ShareResult from '@/components/learn/ShareResult';
import TomorrowNote from '@/components/learn/TomorrowNote';
import WideButton from '@/components/learn/WideButton';
import { SkinBackdrop } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { findPcicItem } from '@/data/pcic';
import { requestGate, useIsCloudGuest } from '@/lib/cloud/guest';
import { getDb } from '@/lib/database';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { FlowRow } from '@/lib/learn/a1Flow';
import { introSides } from '@/lib/learn/introCard';
import { isIntroduced } from '@/lib/pcicLevels';
import { PCIC_NEW_BONUS_STEP, PCIC_NEW_BONUS_STEPS } from '@/lib/pcicSession';
import type { Sm2Card } from '@/lib/sm2';
import { useTheme } from '@/lib/ThemeContext';
import { DEFAULT_DAILY_NEW_LIMIT } from '@/lib/usageStats';
import { useSkin } from '@/lib/useSkin';
import { SCREEN_PADDING, styles as pcicStyles } from './pcicStyles';

type Props = {
  /** The count row and the level sheet, the same as over a card. */
  header: ReactNode;
  /** The cards of this level, and of every level (whether today is the first day depends on all of them). */
  allCards: Map<string, Sm2Card>;
  allLevelCards: readonly Sm2Card[];
  newOrder: string[];
  flowRows?: readonly FlowRow[];
  parkedCards: readonly Sm2Card[];
  today: string;
  srsDay: string;
  target: Lang;
  sourceLang: Lang;
  dailyNewLimit?: number;
  sessionAnswered: number;
  sessionNew: number;
  sessionAgain: number;
  onMoreNew: (n: number) => void;
};

/** The words of `order` learned today when today is the learner's first day (no card was introduced earlier); else null. */
export function firstDayWords(cards: readonly Sm2Card[], order: readonly string[], today: string): string[] | null {
  const introduced = cards.filter((c) => c.introducedAt);
  if (introduced.length === 0 || introduced.some((c) => c.introducedAt !== today)) return null;
  const ids = new Set(introduced.map((c) => c.itemId));
  return order.filter((id) => ids.has(id));
}

// The Words tab with nothing left today. On the first day it shows the learned words and what comes tomorrow, later the counts.
export default function LearnDone(props: Props) {
  const { header, allLevelCards, newOrder, today } = props;
  const { theme } = useTheme();
  const words = firstDayWords(allLevelCards, newOrder, today);
  return (
    <View style={[pcicStyles.container, pcicStyles.doneContainer, { backgroundColor: Colors[theme].background }]}>
      <SkinBackdrop />
      {header}
      {words?.length ? <FirstDay {...props} words={words} /> : <DayDone {...props} />}
    </View>
  );
}

const newWordsLeft = ({ newOrder, allCards }: Props) => newOrder.some((id) => (allCards.get(id)?.state ?? 'new') === 'new');

// More words than this would push the buttons off a phone; the newest ones stay.
const SHOWN_WORDS = 5;

// To a web guest: an account. Every day, not only the first: a guest's words stay on this browser, so guests come back.
function SaveWords() {
  const { theme } = useTheme();
  const guest = useIsCloudGuest();
  const s = t().cloud;
  if (!guest) return null;
  return (
    <View style={styles.save}>
      <WideButton testID="learn-save-words" label={s.saveWords} onPress={() => requestGate('create')} fill="a" />
      <Text style={[styles.note, { color: Colors[theme].textMuted }]}>{s.saveNote}</Text>
    </View>
  );
}

// The learning days in a row, counted today.
function useStreak(): number {
  const [days, setDays] = useState(0);
  useEffect(() => {
    let live = true;
    getDb().getStreak().then((r) => { if (live) setDays(r?.current_count ?? 0); }, () => {});
    return () => { live = false; };
  }, []);
  return days;
}

// The words of these cards in both languages, as the learner sees them.
const wordRows = (ids: readonly string[], target: Lang, sourceLang: Lang) =>
  ids.flatMap((id) => {
    const item = findPcicItem(id);
    const sides = item && introSides(item, target, sourceLang);
    return sides ? [{ id, word: sides.word, translation: sides.translation }] : [];
  });

function FirstDay(props: Props & { words: string[] }) {
  const { words, allCards, srsDay, today, parkedCards, flowRows, target, sourceLang, dailyNewLimit = DEFAULT_DAILY_NEW_LIMIT, onMoreNew } = props;
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { shape } = useSkin().skin;
  const s = t();
  const rows = wordRows(words.slice(-SHOWN_WORDS), target, sourceLang);
  const corner = g.brutal ? radiusStyle(shape.radius) : { borderRadius: radius.md };
  return (
    <ScrollView testID="learn-first-day" style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <TitleText variant="title" style={[pcicStyles.title, { color: colors.text }]}>{s.pcic.firstDayTitle(words.length)}</TitleText>
      <View style={styles.words}>
        {rows.map((row) => (
          <View key={row.id} testID="learn-first-day-word" style={[styles.word, corner, { backgroundColor: g.brutal ? g.paper : colors.card, borderColor: g.border }]}>
            <Text variant="word" style={[styles.target, { color: colors.text }]}>{row.word}</Text>
            <Text style={[styles.source, { color: colors.textMuted }]}>{row.translation}</Text>
          </View>
        ))}
      </View>
      <TomorrowNote cards={allCards} srsDay={srsDay} parked={parkedCards} flowRows={flowRows} today={today} color={colors.text} line={(n) => s.pcic.firstDayTomorrow(n, dailyNewLimit)} />
      <CalendarReminder />
      <SaveWords />
      <ShareResult target={target} words={rows} learned={words.length} days={0} />
      {newWordsLeft(props) ? <WideButton testID="learn-more-new-5" label={s.pcic.moreNew(PCIC_NEW_BONUS_STEPS[0])} onPress={() => onMoreNew(PCIC_NEW_BONUS_STEPS[0])} fill="paper" /> : null}
    </ScrollView>
  );
}

function DayDone(props: Props) {
  const { allCards, newOrder, srsDay, today, parkedCards, flowRows, target, sourceLang, sessionAnswered, sessionNew, sessionAgain, onMoreNew } = props;
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const days = useStreak();
  const newToday = newOrder.filter((id) => allCards.get(id)?.introducedAt === today);
  // How many PCIC items are already introduced (lib/pcicLevels.ts isIntroduced) in the whole
  // list, for the done screen's own progress bar.
  const introducedCount = [...allCards.values()].filter(isIntroduced).length;
  const introducedPct = newOrder.length > 0 ? (introducedCount / newOrder.length) * 100 : 0;
  return (
    <ScrollView testID="learn-day-done" style={styles.scroll} contentContainerStyle={styles.dayContent} showsVerticalScrollIndicator={false}>
      <View style={pcicStyles.doneHeader}>
        {/* drawn badge (check mark + confetti) instead of the 🎉 emoji, in the neo-brutalist style. */}
        <DoneBadge />
        <TitleText variant="title" style={[pcicStyles.title, { color: colors.text }]}>{s.pcic.doneTitle}</TitleText>
      </View>
      {days > 1 ? <Text testID="learn-streak" style={[styles.streak, { color: colors.text }]}>{s.stats.streakNote(days)}</Text> : null}
      <TomorrowNote cards={allCards} srsDay={srsDay} parked={parkedCards} flowRows={flowRows} today={today} color={colors.text} />
      <CalendarReminder />
      <SaveWords />
      <ShareResult target={target} words={wordRows(newToday.slice(-SHOWN_WORDS), target, sourceLang)} learned={newToday.length} days={days} />
      {g.brutal ? (
        <View style={pcicStyles.tilesRow}>
          {([['b', sessionAnswered, s.pcic.tileAnswered], ['paper', sessionNew, s.pcic.tileNew], ['a', sessionAgain, s.pcic.tileAgain]] as const).map(([fill, n, label]) => (
            <BrutalBox key={label} testID="learn-done-tile" fill={fill} style={pcicStyles.brutalTile} boxStyle={pcicStyles.brutalTileBox}>
              <Text style={[pcicStyles.tileNumber, { color: textOnFill(g, fill), fontWeight: '500' }]}>{n}</Text>
              <Text style={[pcicStyles.tileLabel, { color: textOnFill(g, fill) }]}>{label}</Text>
            </BrutalBox>
          ))}
        </View>
      ) : (
      <View style={pcicStyles.tilesRow}>
        <View style={[pcicStyles.tile, { backgroundColor: '#38BDF8' }]}>
          <Text style={pcicStyles.tileNumber}>{sessionAnswered}</Text>
          <Text style={pcicStyles.tileLabel}>{s.pcic.tileAnswered}</Text>
        </View>
        <View style={[pcicStyles.tile, { backgroundColor: colors.successFill }]}>
          <Text style={pcicStyles.tileNumber}>{sessionNew}</Text>
          <Text style={pcicStyles.tileLabel}>{s.pcic.tileNew}</Text>
        </View>
        <View style={[pcicStyles.tile, { backgroundColor: '#F472B6' }]}>
          <Text style={pcicStyles.tileNumber}>{sessionAgain}</Text>
          <Text style={pcicStyles.tileLabel}>{s.pcic.tileAgain}</Text>
        </View>
      </View>
      )}
      <View style={pcicStyles.introducedBlock}>
        <Text style={[pcicStyles.introducedLabel, { color: colors.tabIconDefault }]}>
          {s.pcic.introduced(introducedCount, newOrder.length)}
        </Text>
        <ProgressBar pct={introducedPct} trackStyle={pcicStyles.introducedTrack} trackColor={colors.card} fillStyle={pcicStyles.introducedFill} fillColor="#38BDF8" />
      </View>
      {newWordsLeft(props) && (
        // +5 / +10 / +15 new words, in one row (the +10 testID is unchanged: learn-more-new).
        <View style={pcicStyles.moreNewBlock}>
          <Text style={[pcicStyles.moreNewHint, { color: colors.tabIconDefault }]}>{s.pcic.moreNewHint}</Text>
          <View style={pcicStyles.moreNewRow}>
            {PCIC_NEW_BONUS_STEPS.map((n) => {
              const testID = n === PCIC_NEW_BONUS_STEP ? 'learn-more-new' : `learn-more-new-${n}`;
              return (
                <ActionButton
                  key={n}
                  testID={testID}
                  accessibilityLabel={s.pcic.moreNew(n)}
                  label={s.pcic.moreNewShort(n)}
                  onPress={() => onMoreNew(n)}
                  brutalStyle={pcicStyles.moreNewBtn}
                  classicStyle={[pcicStyles.checkBtn, pcicStyles.moreNewBtn, { backgroundColor: '#38BDF8' }]}
                  classicTextStyle={pcicStyles.checkBtnText}
                />
              );
            })}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // As wide as the screen, with the padding inside: a scroller clips at its edges, and a wide font reaches a little past the text column.
  scroll: { flex: 1, marginHorizontal: -SCREEN_PADDING },
  content: { gap: spacing.md, paddingHorizontal: SCREEN_PADDING, paddingBottom: spacing.lg },
  dayContent: { gap: 16, paddingHorizontal: SCREEN_PADDING, paddingBottom: spacing.lg },
  words: { gap: spacing.sm },
  word: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.md, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  target: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, flexShrink: 1 },
  source: { fontSize: fontSize.md, flexShrink: 1 },
  save: { gap: spacing.xs },
  streak: { fontSize: fontSize.md, fontWeight: fontWeight.bold, textAlign: 'center' },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
});
