// A laptop browser in the three looks (web, window at least 900 px, a skin with `look`): every wide style hangs on this.
// Phones, narrower windows and the old looks do not change.
import { createContext, useContext, useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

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

const NO_DIALOG = { overlay: null, box: null };
const WIDE_DIALOG = {
  overlay: { justifyContent: 'center', alignItems: 'center' },
  box: { width: '100%', maxWidth: DIALOG, alignSelf: 'center', borderRadius: 20 },
} as const;

/** Sheets and dialogs on a wide window: centered, at most DIALOG wide. */
export function useWideDialog() {
  return useWideLayout() ? WIDE_DIALOG : NO_DIALOG;
}
