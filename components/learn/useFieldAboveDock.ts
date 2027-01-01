import { useCallback, useEffect, useState, type RefObject } from 'react';
import { Platform, TextInput, type HostInstance, type LayoutChangeEvent, type ScrollView, type View } from 'react-native';

import { answerScrollTarget } from '@/components/learn/dockScrollInsets';

// Measured again: the first focus comes a moment after the keyboard, and an animated scroll of the screen's own may still run.
const MEASURE_MS = [60, 400];

/**
 * While typing, scrolls the focused answer field above the docked Check. On a low phone (720 x 1280) the bar covered its lower
 * part, and a tap there answered instead of placing the cursor. Runs when the keyboard, the bar, the card (`cardKey`) or the size of
 * the content changes, also when the keyboard was open already (no event comes then). The scroller must have `dockH + dockLift` of
 * room under its content while typing. Off with `on: false`, and in a browser, which scrolls to the field itself.
 */
export function useFieldAboveDock({ scrollRef, kbHeight, dockH, dockLift, cardKey, on = true }: {
  scrollRef: RefObject<ScrollView | null>;
  kbHeight: number;
  dockH: number;
  dockLift: number;
  cardKey?: string;
  on?: boolean;
}) {
  const [viewportH, setViewportH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const typing = on && kbHeight > 0 && Platform.OS !== 'web';
  useEffect(() => {
    if (!typing || viewportH <= 0) return;
    const timers = MEASURE_MS.map((ms) => setTimeout(() => {
      const inner = (scrollRef.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
      const field = TextInput.State.currentlyFocusedInput() as HostInstance | null;
      if (!inner || !field) return;
      field.measureLayout(inner as never, (_x, y, _w, h) => {
        scrollRef.current?.scrollTo({ y: answerScrollTarget(y, h, viewportH, dockH, dockLift), animated: false });
      }, () => { /* the focused field is not in this scroller */ });
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, [typing, viewportH, contentH, dockH, dockLift, cardKey, scrollRef]);
  return {
    onLayout: useCallback((e: LayoutChangeEvent) => setViewportH(e.nativeEvent.layout.height), []),
    onContentSizeChange: useCallback((_w: number, h: number) => setContentH(h), []),
  };
}
