import { createContext, useContext, useEffect, useMemo, useRef, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { HeaderTitle } from 'expo-router/react-navigation'; // the type alone, no router in the bundle of a bare screen

import { addHeaderGap } from '@/lib/headerGap';

// Lets a screen put its 💬 button into the tab navigator's header (headerRight) without importing the router: the tabs
// layout wraps every screen in this provider (screenLayout). Where there is no provider (jest renders the screens bare)
// the context is null and the button sits in the screen's top right corner instead (components/FeedbackModal.tsx).
export type HeaderRightSetter = (render: (() => ReactNode) | undefined) => void;

export const FeedbackHeaderContext = createContext<HeaderRightSetter | null>(null);

// Lets a screen draw around its own title in the same header (the Learn tab of the looks: the level beside it, the day's
// counts under it). `row` gets the title as every tab has it; undefined gives the plain title back. Null where there is no
// provider, or it was given no `title`: the screen then draws the row itself.
export type HeaderRow = (title: ReactNode) => ReactNode;
export type HeaderRowSetter = (row: HeaderRow | undefined) => void;
export const HeaderRowContext = createContext<HeaderRowSetter | null>(null);

// What React Navigation hands to a custom title (HeaderTitle's own props).
export type HeaderTitleProps = ComponentProps<typeof HeaderTitle>;
type HeaderTitleRender = (props: HeaderTitleProps) => ReactNode;
type HeaderOptions = { headerRight?: (() => ReactNode) | undefined; headerTitle?: HeaderTitleRender };

const IsFocusedContext = createContext<(() => boolean) | undefined>(undefined);

export function FeedbackHeaderProvider({
  navigation,
  title,
  children,
}: {
  navigation: { setOptions: (options: HeaderOptions) => void; isFocused?: () => boolean };
  /** The navigator's own title, with a screen's row around it. A stable function. */
  title?: (props: HeaderTitleProps, row?: HeaderRow) => ReactNode;
  children: ReactNode;
}) {
  const setHeaderRight = useMemo<HeaderRightSetter>(
    () => (render) => navigation.setOptions({ headerRight: render && (() => <HeaderEnd isFocused={navigation.isFocused}>{render()}</HeaderEnd>) }),
    [navigation],
  );
  const setHeaderRow = useMemo<HeaderRowSetter | null>(
    () => (title ? (row) => navigation.setOptions({ headerTitle: (props) => title(props, row && ((own) => <IsFocusedContext.Provider value={navigation.isFocused}>{row(own)}</IsFocusedContext.Provider>)) }) : null),
    [navigation, title],
  );
  return (
    <FeedbackHeaderContext.Provider value={setHeaderRight}>
      <HeaderRowContext.Provider value={setHeaderRow}>{children}</HeaderRowContext.Provider>
    </FeedbackHeaderContext.Provider>
  );
}

/** The empty stretch of a screen's own title row, for the same message. */
export function HeaderTitleGap() {
  const gap = useRef<View>(null);
  const isFocused = useContext(IsFocusedContext);
  useEffect(() => addHeaderGap({ view: () => gap.current, isFocused: () => isFocused?.() ?? true, inTitle: true }), [isFocused]);
  return <View ref={gap} collapsable={false} testID="header-title-gap" style={styles.gap} />;
}

// The header's right part starts where the title ends: the empty stretch in front of the button is the gap the "+1 minute"
// message can use on a phone (lib/headerGap.ts).
function HeaderEnd({ isFocused, children }: { isFocused?: () => boolean; children: ReactNode }) {
  const gap = useRef<View>(null);
  useEffect(() => addHeaderGap({ view: () => gap.current, isFocused: () => isFocused?.() ?? true }), [isFocused]);
  return (
    <View style={styles.end}>
      <View ref={gap} collapsable={false} testID="header-gap" style={styles.gap} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  end: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  gap: { flex: 1, alignSelf: 'stretch' },
});
