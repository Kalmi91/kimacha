import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { CAT_PARTS, CAT_SIZE, type CatRole } from '@/components/troubleCatLayers';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, spacing } from '@/constants/Theme';
import { contrastRatio } from '@/lib/contrast';
import { t } from '@/lib/i18n';
import { mixColor } from '@/lib/mixColor';
import { useTheme } from '@/lib/ThemeContext';

// Something does not work right now (no connection, the server is down, a save failed, the app broke): a cat in a helmet mends a
// loudspeaker. Not for a wrong answer, nor for what the learner has to correct (a wrong PIN, a taken name).
// The drawing is assets/images/trouble-cat/cat.svg,
// cut into one-color layers that take the colors of the active look, so it fits every skin. It stands still when the phone
// asks for less motion.

function useCatMotion() {
  // The values at rest are the still picture: tool level, eyes open, spark on.
  const [motion] = useState(() => ({ work: new Animated.Value(0), tail: new Animated.Value(0), blink: new Animated.Value(0), spark: new Animated.Value(1) }));

  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    let gone = false;
    const to = (value: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const { work, tail, blink, spark } = motion;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (still || gone) return;
        loops = [
          Animated.sequence([to(work, 1, 350), to(work, -1, 550), to(work, 1, 550), to(work, -1, 550), to(work, 0, 350), Animated.delay(650)]),
          Animated.sequence([to(tail, 1, 1100), to(tail, -1, 2200), to(tail, 0, 1100)]),
          Animated.sequence([Animated.delay(2600), to(blink, 1, 90), Animated.delay(70), to(blink, 0, 120), Animated.delay(900)]),
          Animated.sequence([to(spark, 0, 300), Animated.delay(1300), to(spark, 1, 160), Animated.delay(240), to(spark, 0.3, 120), to(spark, 1, 120), Animated.delay(500)]),
        ].map((sequence) => Animated.loop(sequence));
        loops.forEach((loop) => loop.start());
      });
    return () => {
      gone = true;
      loops.forEach((loop) => loop.stop());
    };
  }, [motion]);
  return motion;
}

const swing = (value: Animated.Value, degrees: number) =>
  value.interpolate({ inputRange: [-1, 1], outputRange: [`${-degrees}deg`, `${degrees}deg`] });

// The outline has to show on the helmet and on the loudspeaker: where a look's color is close to its text color, more card goes in.
const underLine = (color: string, card: string, line: string): string => {
  const shares = [0.88, 0.72, 0.56];
  return shares.map((share) => mixColor(color, card, share)).find((c) => contrastRatio(c, line) >= 3) ?? mixColor(color, card, 0.45);
};

function Cat() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { work, tail, blink, spark } = useCatMotion();
  const paint: Record<CatRole, string> = {
    line: colors.text,
    fur: colors.card,
    patch: mixColor(colors.tint, colors.card, 0.45),
    tint: underLine(colors.tint, colors.card, colors.text),
    second: underLine(colors.secondary, colors.card, colors.text),
    shade: mixColor(colors.text, colors.card, 0.2),
    spark: colors.warningFill,
    white: 'white',
    ink: 'black',
  };
  const part = (id: keyof typeof CAT_PARTS): ReactNode =>
    CAT_PARTS[id].layers.map(({ role, source }) => (
      <Image key={`${id}-${role}`} source={source} tintColor={paint[role]} fadeDuration={0} style={[styles.layer, CAT_PARTS[id].box]} />
    ));
  return (
    <View testID="decor-trouble-cat" style={styles.cat} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.part, styles.tail, { transform: [{ rotate: swing(tail, 5) }] }]}>{part('tail')}</Animated.View>
      {part('still')}
      <Animated.View style={[styles.part, styles.arm, { transform: [{ rotate: swing(work, -11) }] }]}>{part('arm')}</Animated.View>
      <Animated.View style={[styles.part, styles.head, { transform: [{ rotate: swing(work, 1.5) }] }]}>
        {part('head')}
        <Animated.View style={[styles.part, { opacity: blink }]}>{part('lids')}</Animated.View>
      </Animated.View>
      <Animated.View style={[styles.part, styles.spanner, { transform: [{ rotate: swing(work, 11) }] }]}>{part('spanner')}</Animated.View>
      <Animated.View style={[styles.part, styles.sparks, { opacity: spark, transform: [{ scale: spark }] }]}>{part('sparks')}</Animated.View>
    </View>
  );
}

/**
 * The message with the cat; `detail` says what the learner can do or what happened. `small`: a half-size cat, for a form, a dialog
 * or a toast. `strings`: for a screen that does not speak the interface language.
 */
export default function TroubleCat({ testID, detailTestID, detail, small = false, strings: s = t().trouble }: {
  testID: string;
  detailTestID?: string;
  detail: string;
  small?: boolean;
  strings?: ReturnType<typeof t>['trouble'];
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View testID={testID} accessibilityRole="alert" style={styles.row}>
      {small ? <View style={styles.smallBox}><Cat /></View> : <Cat />}
      <View style={styles.texts}>
        <Text style={[styles.title, { color: colors.text }]}>{s.title}</Text>
        <Text style={[styles.small, { color: colors.text }]}>{s.cat}</Text>
        <Text testID={detailTestID} style={[styles.small, { color: colors.textMuted }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The text goes under the cat where there is no room beside it (a card, a small phone).
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: spacing.md, rowGap: spacing.sm },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: 160, gap: spacing.xs },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  small: { fontSize: fontSize.sm },
  cat: CAT_SIZE,
  // the drawing is placed in pixels, so it is scaled as a whole
  smallBox: { width: CAT_SIZE.width / 2, height: CAT_SIZE.height / 2, transformOrigin: 'top left', transform: [{ scale: 0.5 }] },
  layer: { position: 'absolute' },
  part: { ...StyleSheet.absoluteFill },
  // What each part turns around: the root of the tail, the shoulder, the neck, the nut, the spot of the spark.
  tail: { transformOrigin: '39px 122px' },
  arm: { transformOrigin: '78px 91px' },
  head: { transformOrigin: '63px 78px' },
  spanner: { transformOrigin: '122px 83px' },
  sparks: { transformOrigin: '129px 63px' },
});
