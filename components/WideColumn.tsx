// The centered column of a wide window (lib/useWideLayout.ts); the background fills the whole window. The two Views are
// there at every width, so a resize only changes their style: the screen keeps its card and the typed text.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';

import SideMenu, { SIDE_MENU_ROUTES } from '@/components/SideMenu';
import { useGrammarColors } from '@/lib/grammarColors';
import { COLUMN, ColumnContext, useWideLayout, wideZoom, type ColumnSize } from '@/lib/useWideLayout';
import { watchScrollers } from '@/lib/wideScroll';

export function WideColumn({ children }: { children: ReactNode }) {
  const wide = useWideLayout();
  const g = useGrammarColors();
  const { width, height } = useWindowDimensions();
  const [size, setSize] = useState<ColumnSize>(null);
  const zoom = wide ? wideZoom(width, height, size) : 1;
  const column = useMemo(() => ({ size, setSize }), [size]);
  const frameRef = useRef<View>(null);
  const columnRef = useRef<View>(null);
  // the scroll bar at the window's edge; again when the column changes its width
  useEffect(() => (wide ? watchScrollers(columnRef.current, frameRef.current, g.mu, zoom) : undefined), [wide, size, g.mu, zoom]);
  return (
    <View ref={frameRef} testID="wide-frame" style={[styles.fill, wide && { backgroundColor: g.bg }]}>
      <View ref={columnRef} testID="wide-column" style={[styles.fill, wide && [styles.column, { maxWidth: size === 'full' ? '100%' : size ?? COLUMN }, { zoom } as unknown as ViewStyle]]}>
        <ColumnContext.Provider value={column}>{children}</ColumnContext.Provider>
      </View>
    </View>
  );
}

// CSS grid is react-native-web's; RN's types do not have it.
const grid = (min: number) => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))`, columnGap: 16, alignItems: 'stretch' }) as unknown as ViewStyle;
const WHOLE_ROW = { gridColumn: '1 / -1' } as unknown as ViewStyle;

/** Cards side by side on a wide window, one under the other as ever elsewhere. `min` = the narrowest a card may be. */
export function useWideGrid(min = 320): { box: ViewStyle | null; wholeRow: ViewStyle | null } {
  const wide = useWideLayout();
  return useMemo(() => (wide ? { box: grid(min), wholeRow: WHOLE_ROW } : { box: null, wholeRow: null }), [wide, min]);
}

/** A screen of the root stack: all but the tab navigator, whose side bar stands at the window's edge. */
export function ColumnFrame({ route, children }: { route: string; children: ReactNode }) {
  const wide = useWideLayout();
  if (route === '(tabs)') return <>{children}</>;
  const active = SIDE_MENU_ROUTES[route];
  if (!active) return <WideColumn>{children}</WideColumn>;
  // The row is there at every width: picking an old look on the Themes page takes the menu away but keeps the page.
  return (
    <View style={styles.row}>
      {wide ? <SideMenu active={active} /> : null}
      <View style={styles.fill}>
        <WideColumn>{children}</WideColumn>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  column: { width: '100%', alignSelf: 'center' },
});
