import { createContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { addHeaderGap } from '@/lib/headerGap';

// Lets a screen put its 💬 button into the tab navigator's header (headerRight) without importing the router: the tabs
// layout wraps every screen in this provider (screenLayout). Where there is no provider (jest renders the screens bare)
// the context is null and the button sits in the screen's top right corner instead (components/FeedbackModal.tsx).
export type HeaderRightSetter = (render: (() => ReactNode) | undefined) => void;

export const FeedbackHeaderContext = createContext<HeaderRightSetter | null>(null);

export function FeedbackHeaderProvider({
  navigation,
  children,
}: {
  navigation: { setOptions: (options: { headerRight?: (() => ReactNode) | undefined }) => void; isFocused?: () => boolean };
  children: ReactNode;
}) {
  const setHeaderRight = useMemo<HeaderRightSetter>(
    () => (render) => navigation.setOptions({ headerRight: render && (() => <HeaderEnd isFocused={navigation.isFocused}>{render()}</HeaderEnd>) }),
    [navigation],
  );
  return <FeedbackHeaderContext.Provider value={setHeaderRight}>{children}</FeedbackHeaderContext.Provider>;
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
