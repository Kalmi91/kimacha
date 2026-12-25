// A laptop browser (web, window at least 900 px), in every skin: every wide style hangs on this.
// Phones and narrower windows do not change.
import { createContext, useContext, useEffect } from 'react';
import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';

import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';

export const WIDE_MIN = 900;
/** The column of the reading and typing screens. */
export const COLUMN = 720;
/** The column of the list screens (lessons, stories, stats, themes): room for cards side by side. */
export const PAGE = 1120;
export const SIDE_BAR = 220;
export const DIALOG = 560;

export function useWideLayout(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= WIDE_MIN;
}

// A big display shows a card in the middle of nothing if everything keeps its phone size, so the content grows with the
// window: ZOOM_WIDTH x ZOOM_HEIGHT is the content area that fits at 1. A list page grows less, it has more to show.
const ZOOM_WIDTH = 960;
const ZOOM_HEIGHT = 620;
const TASK_ZOOM = 1.6;
const PAGE_ZOOM = 1.2;

export function wideZoom(width: number, height: number, size: ColumnSize): number {
  const fits = Math.min((width - SIDE_BAR) / ZOOM_WIDTH, height / ZOOM_HEIGHT);
  const most = typeof size === 'number' && size >= PAGE ? PAGE_ZOOM : TASK_ZOOM;
  return Math.round(Math.max(1, Math.min(fits, most)) * 100) / 100;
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
  const { width, height } = useWindowDimensions();
  const wide = useWideLayout();
  const column = useContext(ColumnContext);
  if (!wide || !column) return width;
  const inner = Math.floor((width - SIDE_BAR) / wideZoom(width, height, column.size));
  return column.size === 'full' ? inner : Math.min(inner, column.size ?? COLUMN);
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
  const wide = useWideLayout();
  const { shape, look } = useSkin().skin;
  const g = useGrammarColors();
  if (!wide) return NO_DIALOG;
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
