import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { LOADING_CATS, LOADING_CAT_SIZE, type CatPart, type Keys } from '@/components/loadingCatLayers';
import Colors from '@/constants/Colors';
import type { Skin } from '@/constants/Skins';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// While something loads: the look's own cat plays (Kálmán 2027-01-02: a cute cat picture, the cat plays and moves, something else in
// every look). Night swats a star, One line rolls its wool, Sweet heads a heart out of the teacup, Kitchen radio catches notes, Race day
// chases a mouse car, Folk night a butterfly. An older look has no cat of its own and keeps the spinner: a picture never goes into another look.
// The movement runs on the native side, so it goes on while the app works; it stands still when the phone asks for less motion.

// One loading place often follows the other (the start, the tab, its lesson): the cat then plays on instead of starting again. A load
// that is over at once shows none, so nothing flashes.
const WAIT_MS = 120;
const FADE_MS = 150;
const FOLLOWS_MS = 500;
let lastSeen = 0;

const STEPS = 8;
/** The keyframes with a soft start and stop between them: the native side only knows straight lines. */
export function smooth(keys: Keys, linear = false): { inputRange: number[]; outputRange: number[] } {
  if (linear) return { inputRange: keys.map(([at]) => at), outputRange: keys.map(([, value]) => value) };
  const inputRange = [keys[0][0]];
  const outputRange = [keys[0][1]];
  keys.slice(1).forEach(([at, value], i) => {
    const [from, start] = keys[i];
    for (let n = 1; n <= STEPS; n++) {
      inputRange.push(from + ((at - from) * n) / STEPS);
      outputRange.push(n === STEPS ? value : start + ((value - start) * (1 - Math.cos((Math.PI * n) / STEPS))) / 2);
    }
  });
  return { inputRange, outputRange };
}

function movement(clock: Animated.Value, { rotate, x, y, opacity, linear }: CatPart['motion']) {
  const along = (keys: Keys) => clock.interpolate(smooth(keys, linear));
  const turn = rotate && smooth(rotate, linear);
  const transform = [
    ...(x ? [{ translateX: along(x) }] : []),
    ...(y ? [{ translateY: along(y) }] : []),
    ...(turn ? [{ rotate: clock.interpolate({ inputRange: turn.inputRange, outputRange: turn.outputRange.map((degrees) => `${degrees}deg`) }) }] : []),
  ];
  return { ...(transform.length > 0 && { transform }), ...(opacity && { opacity: along(opacity) }) };
}

export function PlayingCat({ look }: { look: NonNullable<Skin['look']> }) {
  const { ms, parts } = LOADING_CATS[look];
  const [mountedAt] = useState(() => Date.now());
  const [clock] = useState(() => new Animated.Value(0));
  const [moves] = useState(() => parts.map((part) => movement(clock, part.motion)));
  const [shown] = useState(() => new Animated.Value(Date.now() - lastSeen < FOLLOWS_MS ? 1 : 0));
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    const appear = Animated.timing(shown, { toValue: 1, delay: WAIT_MS, duration: FADE_MS, useNativeDriver: true, isInteraction: false });
    appear.start();
    return () => {
      appear.stop();
      if (Date.now() - mountedAt > WAIT_MS) lastSeen = Date.now();
    };
  }, [shown, mountedAt]);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((still) => {
        if (still || gone) return;
        const play = (duration: number) => Animated.timing(clock, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
        const at = (Date.now() % ms) / ms;
        clock.setValue(at);
        loop = play(ms * (1 - at));
        loop.start(({ finished }) => {
          if (!finished || gone) return;
          clock.setValue(0);
          loop = Animated.loop(play(ms));
          loop.start();
        });
      });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [clock, ms]);

  // the drawing is placed in points, so it is scaled as a whole; a low or narrow place (the keyboard is open) gets a smaller one
  const scale = Math.min(1, (width - 48) / LOADING_CAT_SIZE.width, (height * 0.3) / LOADING_CAT_SIZE.height);
  return (
    <Animated.View testID={`loading-cat-${look}`} style={{ opacity: shown, width: LOADING_CAT_SIZE.width * scale, height: LOADING_CAT_SIZE.height * scale }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[LOADING_CAT_SIZE, styles.stage, { transform: [{ scale }] }]}>
        {parts.map(({ name, box, pivot, source }, i) => (
          <Animated.Image key={name} source={source} fadeDuration={0} style={[styles.part, box, { transformOrigin: `${pivot[0]}px ${pivot[1]}px` }, moves[i]]} />
        ))}
      </View>
    </Animated.View>
  );
}

/** In the place of the spinner. `style` fills the place; the cat stands in the middle of it. */
export default function LoadingCat({ style }: { style?: StyleProp<ViewStyle> }) {
  const { look } = useSkin().skin;
  const { theme } = useTheme();
  if (!look) return <ActivityIndicator size="large" style={style} color={Colors[theme].tint} />;
  return (
    <View testID="loading-cat" style={[styles.place, style]}>
      <PlayingCat key={look} look={look} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: { alignItems: 'center', justifyContent: 'center' },
  stage: { transformOrigin: 'top left' },
  part: { position: 'absolute' },
});
