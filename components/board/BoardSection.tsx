import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { BoardRow } from '@/lib/cloud/board';
import { daysLeft, rowsAround, weekDayIndex } from '@/lib/cloud/boardStats';
import { NAME_MAX, isValidName } from '@/lib/cloud/validate';
import { t } from '@/lib/i18n';
import { mixColor } from '@/lib/mixColor';
import { useTheme } from '@/lib/ThemeContext';
import BoardList from './BoardList';
import MeBar from './MeBar';
import MetricSwitch from './MetricSwitch';
import MyWeekPanel from './MyWeekPanel';
import Podium from './Podium';
import SectionsConsent from './SectionsConsent';
import { useBoard } from './useBoard';

interface Props {
  /** The whole board (switch, podium, own week, every player); closed, only the players around the learner. */
  open: boolean;
  onToggle: () => void;
}

// The weekly leaderboard on the Progress tab. Closed: the 5 players ahead of the learner and the 5 behind. Opened: the XP / time
// switch, the podium, the own place, the own-week panel, the list from the 4th place and the leave link. Phases (useBoard): the join
// form (native without a name), loading, offline, left (list + join button) and ready.
export default function BoardSection({ open, onToggle }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().board;
  const router = useRouter();
  const b = useBoard();

  if (b.phase === 'hidden') return null;

  const { phase, data } = b;
  // `pending`: the switch was just pressed and the answer for it is not here, so the list on screen is the other ranking: load instead
  const ready = phase === 'ready' && data?.me && !b.pending ? data : null;
  const hasData = (phase === 'ready' || phase === 'left') && data;
  const showList = hasData && !b.pending;
  const band = mixColor(colors.secondary, colors.background, 0.3);
  const todayIndex = data ? weekDayIndex(data.weekStart, new Date()) : 0;
  const canJoin = isValidName(b.name) && !b.busy;
  const time = b.shown === 'time';
  const errorLine = b.error === 'offline' ? (
    <TroubleCat testID="board-error" detail={s.offline} small />
  ) : b.error ? (
    <Text testID="board-error" style={[styles.note, { color: colors.dangerText }]}>{s[b.error]}</Text>
  ) : null;
  const button = (testID: string, label: string, onPress: () => void, enabled = true) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled }}
      onPress={onPress}
      disabled={!enabled}
      style={[styles.cta, { backgroundColor: colors.tint, opacity: enabled ? 1 : 0.4 }]}
    >
      <Text style={[styles.ctaText, { color: colors.onTint }]}>{label}</Text>
    </Pressable>
  );

  const empty = data?.rows.every((r) => r.xp === 0);
  const list = (rows: BoardRow[]) => <BoardList rows={rows} gains={b.gains} onGainDone={b.gainDone} animate={!b.reduceMotion} metric={b.shown} />;

  return (
    <Card testID="board-section" classicStyle={styles.card} boxStyle={styles.box} style={styles.outer}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{s.title}</Text>
      {showList && data ? <Text style={[styles.note, styles.left, { color: colors.textMuted }]}>{s.chipLeft(daysLeft(todayIndex))}</Text> : null}
      {open && (
        <View style={[styles.band, { backgroundColor: band }]}>
          {hasData && b.timeSupported ? <MetricSwitch value={b.choice} onChange={b.switchMetric} /> : null}
          <Podium rows={showList && data ? data.rows : null} gains={b.gains} onGainDone={b.gainDone} metric={b.shown} />
        </View>
      )}
      {(phase === 'loading' || (b.pending && hasData)) && <Text testID="board-loading" style={[styles.note, styles.pad, { color: colors.textMuted }]}>{s.loading}</Text>}
      {phase === 'offline' && (
        <View style={styles.form}>
          <TroubleCat testID="board-offline" detail={s.offline} />
          {button('board-retry', t().trouble.retry, b.retry)}
        </View>
      )}
      {phase === 'join' && (
        <View style={styles.form}>
          <Text style={[styles.prompt, { color: colors.text }]}>{s.joinPrompt}</Text>
          <TextInput
            testID="board-name"
            accessibilityLabel={s.namePlaceholder}
            style={[styles.input, { color: colors.text, backgroundColor: mixColor(colors.text, colors.card, 0.08) }]}
            value={b.name}
            onChangeText={b.changeName}
            placeholder={s.namePlaceholder}
            placeholderTextColor={colors.textMuted}
            maxLength={NAME_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={b.join}
          />
          <Text style={[styles.note, { color: colors.textMuted }]}>{s.joinWarning}</Text>
          {errorLine}
          {button('board-join', s.join, b.join, canJoin)}
        </View>
      )}
      {open && ready ? (
        <>
          <MeBar me={ready.me!} rows={ready.rows} metric={b.shown} onLearn={() => router.navigate('/(tabs)' as never)} />
          <SectionsConsent />
          {b.week ? (
            <MyWeekPanel
              me={ready.me!}
              rows={ready.rows}
              days={time ? b.week.minutes : b.week.days}
              todayIndex={todayIndex}
              lastWeek={time ? b.week.lastWeekMinutes : b.week.lastWeek}
              metric={b.shown}
            />
          ) : null}
        </>
      ) : null}
      {showList && data ? (
        empty ? (
          <Text testID="board-empty" style={[styles.note, styles.pad, { color: colors.textMuted }]}>{time ? s.emptyTime : s.empty}</Text>
        ) : (
          list(open ? data.rows.filter((r) => r.rank > 3) : rowsAround(data))
        )
      ) : null}
      {phase === 'left' && (
        <View style={styles.form}>
          <Text style={[styles.note, { color: colors.textMuted }]}>{s.joinWarning}</Text>
          {errorLine}
          {button('board-rejoin', s.join, b.rejoin, !b.busy)}
        </View>
      )}
      {showList ? (
        <Pressable testID="board-toggle" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={[styles.toggle, { borderColor: colors.border }]}>
          <Text style={[styles.toggleText, { color: colors.tintText }]}>{open ? s.showLess : s.showAll}</Text>
        </Pressable>
      ) : null}
      {open && phase === 'ready' && (
        <>
          {errorLine && <View style={styles.pad}>{errorLine}</View>}
          <Pressable testID="board-leave" accessibilityRole="button" onPress={b.confirmLeave} style={styles.leave}>
            <Text style={[styles.leaveText, { color: colors.textMuted }]}>{s.leave}</Text>
          </Pressable>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  outer: { marginBottom: spacing.lg },
  card: { padding: spacing.md, borderRadius: radius.lg },
  box: { padding: spacing.md },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold, paddingHorizontal: spacing.sm },
  left: { paddingHorizontal: spacing.sm, marginBottom: spacing.sm },
  band: { paddingTop: spacing.sm, borderRadius: radius.lg, overflow: 'hidden', marginBottom: spacing.sm },
  toggle: { minHeight: tapTarget, marginTop: spacing.sm, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  toggleText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  pad: { padding: spacing.md },
  form: { padding: spacing.lg, gap: spacing.md },
  prompt: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold },
  input: { minHeight: tapTarget + spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.md, fontSize: fontSize.md },
  note: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  cta: { minHeight: tapTarget + spacing.sm, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  leave: { minHeight: tapTarget, alignSelf: 'center', justifyContent: 'center', marginTop: spacing.xs, paddingHorizontal: spacing.md },
  leaveText: { fontSize: fontSize.xs, textDecorationLine: 'underline' },
});
