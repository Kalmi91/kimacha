import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The sound cannot be reached right now: a cat with a spanner works on it. Drawn from Views in the colors of the active look, so it
// fits every skin. It stands still when the phone asks for less motion.

const TOOL = { ios: 'wrench.fill', android: 'build', web: 'build' } as const;

function Cat() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const [turn] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let gone = false;
    const step = (toValue: number) => Animated.timing(turn, { toValue, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (still || gone) return;
        loop = Animated.loop(Animated.sequence([step(1), step(0)]));
        loop.start();
      });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [turn]);

  const line = { backgroundColor: colors.text };
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['-20deg', '25deg'] });
  return (
    <View testID="decor-trouble-cat" style={styles.cat} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.ear, styles.earLeft, { borderBottomColor: colors.text }]} />
      <View style={[styles.ear, styles.earRight, { borderBottomColor: colors.text }]} />
      <View style={[styles.face, { backgroundColor: colors.card, borderColor: colors.text }]}>
        <View style={[styles.eye, styles.eyeLeft, line]} />
        <View style={[styles.eye, styles.eyeRight, line]} />
        <View style={[styles.nose, { backgroundColor: colors.tint }]} />
        <View style={[styles.whisker, styles.whiskerLeft, styles.up, line]} />
        <View style={[styles.whisker, styles.whiskerLeft, styles.low, line]} />
        <View style={[styles.whisker, styles.whiskerRight, styles.up, line]} />
        <View style={[styles.whisker, styles.whiskerRight, styles.low, line]} />
      </View>
      <Animated.View style={[styles.tool, { transform: [{ rotate }] }]}>
        <LineIcon name={TOOL} color={colors.tint} size={28} />
      </Animated.View>
    </View>
  );
}

/** The message with the cat; `detail` says what the learner can do or what happened. */
export default function TroubleCat({ testID, detail }: { testID: string; detail: string }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().listening.trouble;
  return (
    <View testID={testID} accessibilityRole="alert" style={styles.row}>
      <Cat />
      <View style={styles.texts}>
        <Text style={[styles.title, { color: colors.text }]}>{s.title}</Text>
        <Text style={[styles.small, { color: colors.text }]}>{s.cat}</Text>
        <Text style={[styles.small, { color: colors.textMuted }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  texts: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  small: { fontSize: fontSize.sm },
  cat: { width: 88, height: 72 },
  ear: { position: 'absolute', top: 0, width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderBottomWidth: 20, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  earLeft: { left: 5, transform: [{ rotate: '-14deg' }] },
  earRight: { left: 41, transform: [{ rotate: '14deg' }] },
  face: { position: 'absolute', left: 2, top: 12, width: 64, height: 56, borderRadius: 28, borderWidth: 2 },
  eye: { position: 'absolute', top: 18, width: 7, height: 10, borderRadius: 4 },
  eyeLeft: { left: 15 },
  eyeRight: { right: 15 },
  nose: { position: 'absolute', top: 31, left: 26, width: 8, height: 6, borderRadius: 3 },
  whisker: { position: 'absolute', width: 13, height: 2 },
  whiskerLeft: { left: 5 },
  whiskerRight: { right: 5 },
  up: { top: 33 },
  low: { top: 39 },
  tool: { position: 'absolute', right: 0, bottom: 0 },
});
