// A laptop browser in the three looks (web, window at least 900 px, a skin with `look`): every wide style hangs on this.
// Phones, narrower windows and the old looks do not change; only the dialogs (useWideDialog) are the same in every look.
import { createContext, useContext, useEffect } from 'react';
import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';

import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';

export const WIDE_MIN = 900;
/** The column of the reading and typing screens. */
export const COLUMN = 720;
export const SIDE_BAR = 220;
export const DIALOG = 560;

export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  const { look } = useSkin().skin;
  return Platform.OS === 'web' && width >= WIDE_MIN && !!look;
}

/** A screen may ask for a wider column than COLUMN; 'full' = the whole content area. */
export type ColumnSize = number | 'full' | null;
export const ColumnContext = createContext<{ size: ColumnSize; setSize: (size: ColumnSize) => void } | null>(null);

export function useColumnWidth(size: ColumnSize) {
  const setSize = useContext(ColumnContext)?.setSize;
  useEffect(() => {
    setSize?.(size);
    return () => setSize?.(null);
  }, [size, setSize]);
}

/** For a part of a screen that wants its own column only while it is drawn. */
export function ColumnWidth({ size }: { size: ColumnSize }) {
  useColumnWidth(size);
  return null;
}

/** The width a screen's content really gets: for what sizes itself by the window. */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  const wide = useWideLayout();
  const column = useContext(ColumnContext);
  if (!wide || !column) return width;
  return column.size === 'full' ? width - SIDE_BAR : Math.min(width, column.size ?? COLUMN);
}

type WideDialog = { overlay: ViewStyle | null; frame: ViewStyle | null; box: ViewStyle | null };
const NO_DIALOG: WideDialog = { overlay: null, frame: null, box: null };
const OVERLAY: ViewStyle = { justifyContent: 'center', alignItems: 'center' };
const FRAME: ViewStyle = { width: '100%', maxWidth: DIALOG, alignSelf: 'center' };
const DIALOG_RADIUS = 20;

/**
 * Sheets and dialogs on a wide window, in every look: centered, at most DIALOG wide. `frame` is the size alone, for a box
 * that draws its own edge (BrutalBox); `box` also closes the edge of a bottom sheet all around, with the look's own corner and line.
 */
export function useWideDialog(): WideDialog {
  const { width } = useWindowDimensions();
  const { shape, look } = useSkin().skin;
  const g = useGrammarColors();
  if (Platform.OS !== 'web' || width < WIDE_MIN) return NO_DIALOG;
  const own = g.brutal && !look;
  const radius = own ? shape.radius : DIALOG_RADIUS;
  const [topLeft, topRight, bottomRight, bottomLeft] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius;
  const line = own ? shape.borderWidth : g.brutal ? 1 : 0;
  return {
    overlay: OVERLAY,
    frame: FRAME,
    // every corner and the top line by name: the bottom sheets set those, and the longer name wins over `borderRadius`
    box: {
      ...FRAME,
      borderTopLeftRadius: topLeft,
      borderTopRightRadius: topRight,
      borderBottomRightRadius: bottomRight,
      borderBottomLeftRadius: bottomLeft,
      borderWidth: line,
      borderTopWidth: line,
      borderColor: own ? g[shape.borderColor ?? 'ink'] : g.border,
    },
  };
}
