import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '@/components/KText';
import { ScreenHeader } from '@/components/ScreenHeader';
import { LineIcon } from '@/components/SpeakButton';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { ProgressBar, themedEdgeStyle } from '@/components/grammar/Themed';
import PlayerCard from '@/components/listening/PlayerCard';
import { SkinBackdrop } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { booksFor, byLevel, tracksOf } from '@/lib/listening/library';
import { openListening, playAt, useListening } from '@/lib/listening/player';
import { DAILY_GOAL_SEC, secondsToday } from '@/lib/listening/progress';
import ScreenFeedback from '@/lib/screenFeedback';
import { clock } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// The Listening screen, opened from the Practice tab: every recording of the target language in one queue, easy level first, and the
// day's 60 minutes. The player itself is lib/listening/player.ts: leaving this screen does not stop it.
export default function ListeningScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const router = useRouter();
  const { refresh, target } = useLearner();
  const player = useListening();

  const load = useCallback(async () => {
    const learner = await refresh(['direction']);
    await openListening(tracksOf(booksFor(learner.target, t().speechTab)));
  }, [refresh]);
  useScreenLoad(load);

  const seconds = secondsToday(player.day, new Date());
  const reached = seconds >= DAILY_GOAL_SEC;
  const goalText = s.listening.goal(Math.floor(seconds / 60), DAILY_GOAL_SEC / 60);

  return (
    <View testID="listening-screen" style={[styles.screen, { backgroundColor: colors.background }]}>
      <SkinBackdrop />
      <ScreenHeader testID="listening-screen-back" onBack={() => router.back()} title={s.listening.title} titleVariant="title" />
      {player.ready && (
        <ScrollView contentContainerStyle={styles.content}>
          <Card classicStyle={styles.card} boxStyle={styles.box}>
            <View style={styles.goalRow}>
              <Text style={[styles.goalLabel, { color: colors.text }]}>{reached ? `✓ ${s.listening.goalDone}` : s.listening.today}</Text>
              <Text testID="listening-goal" style={[styles.goalLabel, { color: colors.text }]}>{goalText}</Text>
            </View>
            <ProgressBar testID="listening-goal-bar" pct={Math.min(100, (seconds / DAILY_GOAL_SEC) * 100)} trackColor={colors.border} fillColor={colors.tint} fillStyle={styles.fill} />
          </Card>

          {player.tracks.length === 0 ? (
            <Text testID="listening-empty" style={[styles.empty, { color: colors.text }]}>{s.listening.empty}</Text>
          ) : (
            <PlayerCard player={player} />
          )}

          {byLevel(player.tracks).map((group) => (
            <View key={group.level} style={styles.group}>
              <Text accessibilityRole="header" style={[styles.level, { color: colors.textMuted }, softCaseStyle(g)]}>{group.level}</Text>
              {group.tracks.map((track) => {
                const index = player.tracks.indexOf(track);
                const current = index === player.index;
                const sounding = current && player.playing;
                return (
                  <Pressable
                    key={track.id}
                    testID={`listening-track-${track.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${sounding ? s.speechTab.pause : s.speechTab.play}: ${track.title}`}
                    accessibilityState={{ selected: current }}
                    onPress={() => playAt(index)}
                    style={[styles.row, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: current ? colors.tint : colors.border }, current && styles.current]}
                  >
                    <LineIcon
                      name={sounding ? { ios: 'pause.fill', android: 'pause', web: 'pause' } : { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }}
                      color={colors.text}
                      size={24}
                    />
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{track.title}</Text>
                    {track.durationSec > 0 && <Text style={[styles.length, { color: colors.textMuted }]}>{clock(track.durationSec)}</Text>}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
      )}
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard={`listening:${player.tracks[player.index]?.id ?? 'empty'}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.xl, gap: spacing.lg },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  // no radius: a boxed look brings its own corner
  box: { padding: spacing.lg, gap: spacing.sm },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  goalLabel: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  fill: { height: '100%' },
  empty: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
  group: { gap: spacing.sm },
  level: { fontSize: fontSize.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: tapTarget, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  current: { borderWidth: 2 },
  rowTitle: { flex: 1, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  length: { fontSize: fontSize.sm },
});
