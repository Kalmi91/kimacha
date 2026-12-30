import { useState } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

// Race day's slanted fill, laid behind a button's content: a parallelogram leaning right, `cut` px at each side.
// Web: one clipped View (scripts/ui-overlap.mjs reads its colour as the text's background). Phone: a rectangle between two border triangles, because Android drops skewX from a transform.
type Props = {
  color: string;
  cut: number;
  /** A 2 px edge around the fill (a white button on a white card). */
  edge?: string;
  edgeWidth?: number;
  /** The height until the first layout is measured. */
  height?: number;
  testID?: string;
};

export default function SlantFill({ color, cut, edge, edgeWidth = 2, height = 48, testID }: Props) {
  const [size, setSize] = useState(height);
  // the slanted sides need a wider inset for the same edge
  const inner = edge ? { top: edgeWidth, bottom: edgeWidth, left: edgeWidth + 1, right: edgeWidth + 1 } : null;
  return (
    <View testID={testID} pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout.height)}>
      {edge ? <Slant color={edge} cut={cut} height={size} /> : null}
      <View style={[StyleSheet.absoluteFill, inner]}>
        <Slant color={color} cut={cut} height={inner ? size - 2 * edgeWidth : size} />
      </View>
    </View>
  );
}

function Slant({ color, cut, height }: { color: string; cut: number; height: number }) {
  if (Platform.OS === 'web') {
    const clipPath = `polygon(${cut}px 0, 100% 0, calc(100% - ${cut}px) 100%, 0 100%)`;
    return <View testID="slant-color" style={[StyleSheet.absoluteFill, { backgroundColor: color }, { clipPath } as unknown as ViewStyle]} />;
  }
  return (
    <>
      <View style={[styles.corner, { left: 0, borderLeftWidth: cut, borderBottomWidth: height, borderBottomColor: color }]} />
      {/* half a pixel under each triangle, so that no seam shows between them */}
      <View style={[styles.middle, { left: cut - 0.5, right: cut - 0.5, backgroundColor: color }]} />
      <View style={[styles.corner, { right: 0, borderRightWidth: cut, borderTopWidth: height, borderTopColor: color }]} />
    </>
  );
}

/** A panel's bottom right corner cut off: a triangle in the colour of the ground behind the panel. */
export function CutCorner({ size, ground }: { size: number; ground: string }) {
  return <View pointerEvents="none" style={[styles.corner, { right: 0, bottom: 0, borderLeftWidth: size, borderBottomWidth: size, borderBottomColor: ground }]} />;
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', width: 0, height: 0, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  middle: { position: 'absolute', top: 0, bottom: 0 },
});
