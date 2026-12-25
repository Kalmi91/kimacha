import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { spacing } from '@/constants/Theme';
import { PAGE, useColumnWidth, useContentWidth, useWideLayout } from '@/lib/useWideLayout';

const PANEL = 320;
// the lessons beside the panel need at least two thirds of this; a smaller browser window keeps the one column
const PANES_MIN = 860;

interface Props {
  searching: boolean;
  /** The Big test card stands above the lessons until there is a result, below them after it. */
  bigTestFirst: boolean;
  bodyStyle: StyleProp<ViewStyle>;
  overall: ReactNode;
  bigTest: ReactNode;
  levels: ReactNode;
  next: ReactNode;
  testRow: ReactNode;
  search: ReactNode;
  footNote: ReactNode;
  /** The lessons. */
  children: ReactNode;
}

/** The order of the Grammar tab's parts: one column on a phone, the lessons beside a panel that stays in view on a laptop. */
export default function CourseLayout({ searching, bigTestFirst, bodyStyle, overall, bigTest, levels, next, testRow, search, footNote, children }: Props) {
  useColumnWidth(PAGE);
  const wide = useWideLayout();
  const panes = useContentWidth() >= PANES_MIN && wide;
  if (panes) {
    return (
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View testID="grammar-lessons-pane" style={styles.lessons}>
          <View style={styles.toolbar}>
            <View style={styles.levels}>{levels}</View>
            <View style={styles.search}>{search}</View>
          </View>
          {children}
          {searching ? null : footNote}
        </View>
        <View testID="grammar-side-panel" style={[styles.panel, STICKY]}>
          {next}
          {overall}
          {testRow}
          {bigTest}
        </View>
      </ScrollView>
    );
  }
  // While searching, the rest of the tab steps aside so only the matching lessons show. The search field sits at a fixed
  // child position, so it is the same mounted element while typing.
  return (
    <ScrollView contentContainerStyle={bodyStyle} keyboardShouldPersistTaps="handled">
      {searching ? null : overall}
      {!searching && bigTestFirst ? bigTest : null}
      {searching ? null : levels}
      {searching ? null : next}
      {searching ? null : testRow}
      {search}
      {children}
      {!searching && !bigTestFirst ? bigTest : null}
      {searching ? null : footNote}
    </ScrollView>
  );
}

// The panel stays in view while the lessons scroll. Only the browser knows `sticky`, so React Native's types do not have it.
const STICKY = { position: 'sticky', top: spacing.lg } as unknown as ViewStyle;

const styles = StyleSheet.create({
  page: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl, padding: spacing.lg, paddingBottom: spacing.xl },
  lessons: { flex: 1, minWidth: 0, gap: spacing.md },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  levels: { flex: 3 },
  search: { flex: 2 },
  panel: { width: PANEL, gap: spacing.md },
});
