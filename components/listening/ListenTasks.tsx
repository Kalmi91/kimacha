import { useCallback, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import LevelRow from '@/components/speech/LevelRow';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { PCIC_LEVELS, type PcicLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { useLearner } from '@/lib/learner';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { LISTENING_PROGRESS_KEY, clock, listenTeaser, listenTitle, listeningItems, type ListeningData } from '@/lib/speech/listening';
import { SPEECH_LEVEL_KEY } from '@/lib/speech/stories';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// Fewer recordings than this (English, Hungarian) are listed all at once: a level row would open empty levels.
const LEVELS_FROM = 10;

const isLevel = (x: unknown): x is PcicLevel => typeof x === 'string' && (PCIC_LEVELS as string[]).includes(x);

// The recordings with questions on the Listening tab: the chosen level, the finished ones and the open one.
export function useListenTasks() {
  const { refresh, target } = useLearner();
  const [level, setLevel] = useState<PcicLevel>('A1');
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const items = listeningItems(target);
  const open = items.find((x) => x.id === openId) ?? null;

  const load = useCallback(async () => {
    await refresh(['direction']);
    const db = getDb();
    const saved = await loadResumeValue(db, SPEECH_LEVEL_KEY);
    if (isLevel(saved)) setLevel(saved);
    setDone(new Set((await db.getGameProgress(LISTENING_PROGRESS_KEY)).filter((r) => r.state === 'done').map((r) => r.itemId)));
  }, [refresh]);
  useScreenLoad(load);

  // Android's Back closes the open recording, like its own back button.
  const isOpen = open !== null;
  useFocusEffect(
    useCallback(() => {
      if (!isOpen) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setOpenId(null);
        return true;
      });
      return () => subscription.remove();
    }, [isOpen]),
  );

  return {
    target,
    items,
    level,
    done,
    open,
    chooseLevel: (next: PcicLevel) => {
      setLevel(next);
      void saveResumeValue(getDb(), SPEECH_LEVEL_KEY, next);
    },
    show: (item: ListeningData) => setOpenId(item.id),
    close: () => setOpenId(null),
    finish: () => open && setDone((all) => new Set(all).add(open.id)),
  };
}

export default function ListenTasks({ tasks }: { tasks: ReturnType<typeof useListenTasks> }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const sx = t().speechTab;
  const { items, target, level, done } = tasks;
  if (items.length === 0) return null;
  const byLevel = items.length >= LEVELS_FROM;
  const shown = byLevel ? items.filter((x) => x.level === level) : items;
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{sx.questionsSection}</Text>
      {byLevel && <LevelRow level={level} onLevel={tasks.chooseLevel} />}
      {shown.map((item) => (
        <Pressable key={item.id} testID={`speech-listen-card-${item.id}`} accessibilityRole="button" onPress={() => tasks.show(item)}>
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <View style={styles.cardText}>
              <Text style={[styles.title, { color: colors.text }]}>{listenTitle(item.id, sx)}</Text>
              <Text style={[styles.teaser, { color: colors.textMuted }]}>{listenTeaser(item.id, target, sx)}</Text>
              {item.durationSec > 0 && <Text testID={`speech-listen-length-${item.id}`} style={[styles.teaser, { color: colors.textMuted }]}>{clock(item.durationSec)}</Text>}
            </View>
            {done.has(item.id) && (
              <Text testID={`speech-listen-done-${item.id}`} accessibilityLabel={sx.listenDoneA11y} style={[styles.badge, { color: colors.successText }]}>
                ✓
              </Text>
            )}
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  heading: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brutalCard: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardText: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  teaser: { fontSize: fontSize.sm },
  badge: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
