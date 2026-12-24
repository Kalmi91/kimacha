import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';
import { ProgressBar } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, spacing, tapTarget } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { SKIP_SEC } from '@/lib/listening/player';
import { clock } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';

// Web: the browser keeps the vertical scroll and leaves the horizontal drag to the bar.
const WEB_DRAG = { touchAction: 'pan-y', userSelect: 'none', cursor: 'pointer' } as unknown as ViewStyle;

// The place in the recording: a tap or a drag, by finger or mouse, seeks when it is let go.
export default function SeekBar({ position, duration, onSeek }: { position: number; duration: number; onSeek: (seconds: number) => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  // the bar's left edge on the page, from where the finger went down
  const left = useRef(0);

  const at = (e: GestureResponderEvent) => (width > 0 ? Math.min(1, Math.max(0, (e.nativeEvent.pageX - left.current) / width)) : 0) * duration;
  const shown = drag ?? Math.min(position, duration > 0 ? duration : position);
  return (
    <View>
      <View
        testID="listening-seek"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t().speechTab.seekA11y}
        accessibilityValue={{ text: `${clock(shown)} / ${clock(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onSeek(position + (e.nativeEvent.actionName === 'increment' ? SKIP_SEC : -SKIP_SEC))}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        style={[styles.hit, WEB_DRAG]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => duration > 0}
        // true: Android's ScrollView may not take a started drag.
        onResponderGrant={(e) => {
          left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          setDrag(at(e));
          return true;
        }}
        onResponderMove={(e) => setDrag(at(e))}
        onResponderTerminationRequest={() => false}
        onResponderRelease={(e) => {
          onSeek(at(e));
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
      >
        <View pointerEvents="none">
          <ProgressBar testID="listening-seek-bar" pct={duration > 0 ? (shown / duration) * 100 : 0} trackColor={colors.border} fillColor={colors.tint} fillStyle={styles.fill} />
        </View>
      </View>
      <View style={styles.times}>
        <Text testID="listening-elapsed" style={[styles.time, { color: colors.textMuted }]}>{clock(shown)}</Text>
        <Text testID="listening-total" style={[styles.time, { color: colors.textMuted }]}>{clock(duration)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { minHeight: tapTarget, justifyContent: 'center' },
  fill: { height: '100%' },
  times: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  time: { fontSize: fontSize.sm },
});
