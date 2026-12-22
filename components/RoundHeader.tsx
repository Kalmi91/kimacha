import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { CloseButton, ProgressBar } from '@/components/grammar/Themed';
import XpChip from '@/components/XpChip';
import Colors from '@/constants/Colors';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';

// The one header of every round: exit on the left, progress bar, an optional centre slot (clock, counter, combo
// sticker), the XP chip, the feedback button on the right. Each part shows only when its prop is given.
export default function RoundHeader({
  onExit,
  exitTestID,
  exitLabel,
  progress,
  progressTestID,
  center,
  xp = true,
  level,
  languagePair,
  currentCard,
}: {
  onExit?: () => void;
  exitTestID?: string;
  exitLabel?: string;
  progress?: { done: number; total: number };
  progressTestID?: string;
  center?: ReactNode;
  xp?: boolean;
  level?: string;
  languagePair?: string;
  currentCard?: string;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const segments = progress ? Math.min(8, Math.max(5, progress.total)) : 8;
  const pct = progress && progress.total > 0 ? Math.max(0, Math.min(100, (progress.done / progress.total) * 100)) : 0;
  return (
    <View testID="round-header" style={styles.row}>
      {onExit ? <CloseButton onPress={onExit} testID={exitTestID} label={exitLabel} arrowStyle={[styles.glyph, { color: colors.text }]} /> : null}
      {progress ? (
        <View style={styles.bar}>
          <ProgressBar
            testID={progressTestID}
            pct={pct}
            segments={segments}
            trackStyle={styles.track}
            trackColor={colors.border}
            fillStyle={styles.fill}
            fillColor={colors.tint}
            trackProps={progressTestID ? { testID: progressTestID } : undefined}
          />
        </View>
      ) : null}
      {center}
      {progress ? null : <View style={styles.bar} />}
      {xp ? <XpChip flush /> : null}
      {currentCard ? <ScreenFeedback placement="inline" nightEmoji level={level ?? ''} languagePair={languagePair ?? ''} currentCard={currentCard} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  glyph: { fontSize: 20 },
  bar: { flex: 1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
