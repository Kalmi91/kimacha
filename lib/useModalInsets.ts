import type { ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// An Android Modal is a window of its own, drawn edge to edge: the root layout's gutter (lib/bottomGutter.ts) does not reach
// it, so its bottom runs under the navigation bar (the three buttons, about 48 dp). Every <Modal> takes its bottom room from here
// (lib/__tests__/navigationBar.test.ts checks that).

/**
 * `sheet`: a sheet on the bottom edge; its background goes down behind the navigation bar, its content stays above it.
 * `overlay`: the padded area around a centered box, which then never reaches the status bar or the navigation bar.
 * Both take the padding the box has on a phone without bars.
 */
export function useModalInsets() {
  const { top, bottom } = useSafeAreaInsets();
  return {
    sheet: (padding: number): ViewStyle => ({ paddingBottom: padding + bottom }),
    overlay: (padding: number): ViewStyle => ({ paddingTop: padding + top, paddingBottom: padding + bottom }),
  };
}
