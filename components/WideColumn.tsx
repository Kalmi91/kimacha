// The centered column of a wide window (lib/useWideLayout.ts); the background fills the whole window. The two Views are
// there at every width, so a resize only changes their style: the screen keeps its card and the typed text.
import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGrammarColors } from '@/lib/grammarColors';
import { COLUMN, ColumnContext, useWideLayout, type ColumnSize } from '@/lib/useWideLayout';

export function WideColumn({ children }: { children: ReactNode }) {
  const wide = useWideLayout();
  const g = useGrammarColors();
  const [size, setSize] = useState<ColumnSize>(null);
  const column = useMemo(() => ({ size, setSize }), [size]);
  return (
    <View testID="wide-frame" style={[styles.fill, wide && { backgroundColor: g.bg }]}>
      <View testID="wide-column" style={[styles.fill, wide && [styles.column, { maxWidth: size === 'full' ? '100%' : size ?? COLUMN }]]}>
        <ColumnContext.Provider value={column}>{children}</ColumnContext.Provider>
      </View>
    </View>
  );
}

/** A screen of the root stack: all but the tab navigator, whose side bar stands at the window's edge. */
export function ColumnFrame({ route, children }: { route: string; children: ReactNode }) {
  return route === '(tabs)' ? <>{children}</> : <WideColumn>{children}</WideColumn>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { width: '100%', alignSelf: 'center' },
});
