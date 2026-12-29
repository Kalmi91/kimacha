import { useMemo, useRef } from 'react';
import type { ScrollView } from 'react-native';

/**
 * Brings the end of a scroller into view once its answer was checked: the result and Next of a long word order task came below
 * the edge of a phone. `scroll` goes on the ScrollView, `mark` is called when Check is pressed.
 */
export function useCheckedEnd() {
  const ref = useRef<ScrollView>(null);
  const checked = useRef(false);
  return useMemo(() => {
    const onContentSizeChange = () => {
      if (!checked.current) return;
      checked.current = false;
      ref.current?.scrollToEnd({ animated: true });
    };
    const mark = () => {
      checked.current = true;
    };
    return { scroll: { ref, onContentSizeChange }, mark };
  }, []);
}
