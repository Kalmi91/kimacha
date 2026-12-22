import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';
import { fontSize, fontWeight, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { DEFAULT_RATE, RATES } from '@/lib/speech/listening';

const THUMB = 24;
const LAST = RATES.length - 1;
const clampStep = (i: number) => Math.min(LAST, Math.max(0, i));
const label = (rate: number) => `${rate}x`;
// Web: the browser keeps the vertical scroll and leaves the horizontal drag to the bar.
const WEB_DRAG = { touchAction: 'pan-y', userSelect: 'none', cursor: 'pointer' } as unknown as ViewStyle;

interface Props {
  value: number;
  /** The voice follows the thumb. */
  onChange: (rate: number) => void;
  /** Once per gesture, when the finger lifts (or a tap, a key or a screen-reader step): save it. */
  onCommit: (rate: number) => void;
}

// The speed of a story as one bar with a round thumb (the four looks; the old looks have a button per speed).
export default function SpeedBar({ value, onChange, onCommit }: Props) {
  const g = useGrammarColors();
  const [width, setWidth] = useState(0);
  const start = useRef({ x: 0, y: 0, left: 0 });
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);

  const change = (step: number) => {
    const next = RATES[clampStep(step)];
    if (next === latest.current) return;
    latest.current = next;
    onChange(next);
  };
  // x = measured from the left edge of the bar; the thumb's centre runs from THUMB/2 to width - THUMB/2.
  const stepAt = (x: number) => Math.round(((x - THUMB / 2) / Math.max(1, width - THUMB)) * LAST);
  const stepBy = (by: number) => {
    change(RATES.indexOf(latest.current) + by);
    onCommit(latest.current);
  };
  const follow = (e: GestureResponderEvent) => change(stepAt(e.nativeEvent.pageX - start.current.left));

  const at = (rate: number) => `${(RATES.indexOf(rate) / LAST) * 100}%` as const;
  const track = g.extra.progressTrack ?? g.border;

  return (
    <View>
      <Text testID="speech-listen-speed-value" style={[styles.value, { color: g.ink }]}>{label(value)}</Text>
      {/* A drag is claimed only once it runs sideways, so a swipe up or down still scrolls the page. */}
      <View
        testID="speech-listen-speed-drag"
        style={WEB_DRAG}
        onStartShouldSetResponderCapture={(e) => {
          const { pageX, pageY, locationX } = e.nativeEvent;
          start.current = { x: pageX, y: pageY, left: pageX - locationX };
          return false;
        }}
        onMoveShouldSetResponderCapture={(e) => {
          const dx = Math.abs(e.nativeEvent.pageX - start.current.x);
          return dx > 4 && dx > Math.abs(e.nativeEvent.pageY - start.current.y);
        }}
        // true: Android's ScrollView may not take a started drag.
        onResponderGrant={(e) => {
          follow(e);
          return true;
        }}
        onResponderMove={follow}
        onResponderTerminationRequest={() => false}
        onResponderRelease={() => onCommit(latest.current)}
        onResponderTerminate={() => onCommit(latest.current)}
      >
        <Pressable
          testID="speech-listen-speed"
          accessibilityRole="adjustable"
          accessibilityLabel={t().speechTab.speedA11y(label(value))}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => stepBy(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          accessibilityValue={{ text: label(value) }}
          aria-valuemin={RATES[0]}
          aria-valuemax={RATES[LAST]}
          aria-valuenow={value}
          aria-valuetext={label(value)}
          // web only: the arrow keys, Home and End
          {...({
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              const by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'Home' ? -LAST : e.key === 'End' ? LAST : 0;
              if (!by) return;
              e.preventDefault();
              stepBy(by);
            },
          } as object)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onPress={(e) => {
            // Enter or Space on the focused bar is a press without a place: nothing to jump to.
            // react-native-web hands over the DOM click, which has offsetX instead of locationX.
            const x = e.nativeEvent.locationX ?? (e.nativeEvent as unknown as { offsetX?: number }).offsetX;
            if (!Number.isFinite(x) || width <= 0) return;
            change(stepAt(x));
            onCommit(latest.current);
          }}
          style={styles.hit}
        >
          <View pointerEvents="none" style={styles.rail}>
            <View style={[styles.track, { backgroundColor: track }, g.extra.barEdge ? { borderWidth: 1, borderColor: g.extra.barEdge } : null]}>
              <View style={[styles.fill, { width: at(value), backgroundColor: g.extra.progressFill ?? g.a }]} />
            </View>
            <View style={[styles.mark, { left: at(DEFAULT_RATE), backgroundColor: g.mu }]} />
            <View testID="speech-listen-speed-thumb" style={[styles.thumb, { left: at(value), backgroundColor: g.a, borderColor: g.paper }]} />
          </View>
        </Pressable>
      </View>
      <View style={styles.ends}>
        <Text style={[styles.end, { color: g.mu }]}>{label(RATES[0])}</Text>
        <Text style={[styles.end, { color: g.mu }]}>{label(RATES[LAST])}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  value: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
  hit: { minHeight: tapTarget, justifyContent: 'center' },
  rail: { marginHorizontal: THUMB / 2, height: THUMB, justifyContent: 'center' },
  track: { height: spacing.sm, borderRadius: spacing.sm, overflow: 'hidden' },
  fill: { height: '100%' },
  mark: { position: 'absolute', width: 2, height: 16, marginLeft: -1, top: 4 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3, marginLeft: -THUMB / 2, top: 0 },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  end: { fontSize: fontSize.sm },
});
