// The centered column of a wide window (lib/useWideLayout.ts); the background fills the whole window. The two Views are
// there at every width, so a resize only changes their style: the screen keeps its card and the typed text.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import SideMenu, { SIDE_MENU_ROUTES } from '@/components/SideMenu';
import { useGrammarColors } from '@/lib/grammarColors';
import { COLUMN, ColumnContext, useWideLayout, type ColumnSize } from '@/lib/useWideLayout';
import { watchScrollers } from '@/lib/wideScroll';

export function WideColumn({ children }: { children: ReactNode }) {
  const wide = useWideLayout();
  const g = useGrammarColors();
  const [size, setSize] = useState<ColumnSize>(null);
  const column = useMemo(() => ({ size, setSize }), [size]);
  const frameRef = useRef<View>(null);
  const columnRef = useRef<View>(null);
  // the scroll bar at the window's edge; again when the column changes its width
  useEffect(() => (wide ? watchScrollers(columnRef.current, frameRef.current, g.mu) : undefined), [wide, size, g.mu]);
  return (
    <View ref={frameRef} testID="wide-frame" style={[styles.fill, wide && { backgroundColor: g.bg }]}>
      <View ref={columnRef} testID="wide-column" style={[styles.fill, wide && [styles.column, { maxWidth: size === 'full' ? '100%' : size ?? COLUMN }]]}>
        <ColumnContext.Provider value={column}>{children}</ColumnContext.Provider>
      </View>
    </View>
  );
}

/** A screen of the root stack: all but the tab navigator, whose side bar stands at the window's edge. */
export function ColumnFrame({ route, children }: { route: string; children: ReactNode }) {
  const wide = useWideLayout();
  if (route === '(tabs)') return <>{children}</>;
  if (!SIDE_MENU_ROUTES.includes(route)) return <WideColumn>{children}</WideColumn>;
  // The row is there at every width: picking an old look on the Themes page takes the menu away but keeps the page.
  return (
    <View style={styles.row}>
      {wide ? <SideMenu /> : null}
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
