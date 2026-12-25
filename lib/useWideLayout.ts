// A laptop browser (web, window at least 900 px), in every skin: every wide style hangs on this.
// Phones and narrower windows do not change.
import { createContext, useContext, useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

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

const NO_DIALOG = { overlay: null, box: null };
const WIDE_DIALOG = {
  overlay: { justifyContent: 'center', alignItems: 'center' },
  box: { width: '100%', maxWidth: DIALOG, alignSelf: 'center', borderRadius: 20 },
} as const;

/** Sheets and dialogs on a wide window: centered, at most DIALOG wide. */
export function useWideDialog() {
  return useWideLayout() ? WIDE_DIALOG : NO_DIALOG;
}
