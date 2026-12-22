import { useRef, type RefObject } from 'react';
import type { ScrollView, View } from 'react-native';
import { answeredScrollTarget, retypeRowScrollTarget } from './dockScrollInsets';

// E148: when the retype row appears below the revealed answer, scroll the card just enough that the whole row shows.
// `resultRef` (set only by the looks) is the result box above the row.
export function useRetypeRowScroll(scrollRef: RefObject<ScrollView | null>, resultRef?: RefObject<View | null>) {
  const viewportH = useRef(0);
  const rowRef = useRef<View>(null);
  const onRowLayout = () => {
    const inner = (scrollRef.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (inner) rowRef.current?.measureLayout(inner as never, (_x, y, _w, h) => {
      const to = retypeRowScrollTarget(y, h, viewportH.current);
      if (to <= 0) return;
      const go = (at: number) => scrollRef.current?.scrollTo({ y: at, animated: false });
      if (resultRef?.current) resultRef.current.measureLayout(inner as never, (_bx, boxY) => go(answeredScrollTarget(to, boxY)), () => go(to));
      else go(to);
    }, () => {});
  };
  // The viewport also changes after the row showed (the keyboard closes on Enter): measure the row again then.
  const setViewportH = (h: number) => { const changed = viewportH.current !== h; viewportH.current = h; if (changed && rowRef.current) onRowLayout(); };
  return { setViewportH, rowRef, onRowLayout };
}
