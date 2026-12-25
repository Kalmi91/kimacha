import { View } from 'react-native';

// A drawn checkmark, so the "done / correct" mark is not an emoji
// (the green square of the ✅ stuck out of the neo-brutalist style) but a shape drawn
// with the colour taken from the token.
// The shape itself signals too (not only the colour): checkmark = correct / done.
// One turned box with two sides drawn, so the two strokes always meet in one clean corner at the bottom.
export default function CheckMark({ size = 28, color, thickness }: { size?: number; color: string; thickness?: number }) {
  const t = thickness ?? Math.max(3, Math.round(size / 6));
  const short = size * 0.42;
  const long = size * 0.78;
  // turned by 45 degrees the corner hangs below the middle: this much up puts the visible mark in the middle of its box
  const lift = (short / 2) * Math.SQRT1_2;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={{
          position: 'absolute',
          left: (size - short) / 2,
          top: (size - long) / 2 - lift,
          width: short,
          height: long,
          borderRightWidth: t,
          borderBottomWidth: t,
          borderColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}
