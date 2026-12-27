import { useRef, useState, type RefObject } from 'react';
import type { ScrollView, View } from 'react-native';
import { answeredScrollTarget, missingRoom, resultBoxCut, retypeRowScrollTarget } from './dockScrollInsets';

// E148: when the retype row appears below the revealed answer, scroll the card just enough that the whole row shows.
// `resultRef` (set only by the looks) is the result box above the row: the card stops above it instead (answeredScrollTarget),
// and `minHeight` (for the card `key` it was measured on) gives the scroller the room to get there on a short card.
// `tight`: even so the top of the box would be cut, so this card leaves out a right answer's picture, and a
// wrong answer's gets `shrink` dp lower (or goes, AnswerPicture); `compact`: that was not enough (a short phone, two or three
// right answers), so no picture and the lines of the box stand closer. A new viewport asks again.
export function useRetypeRowScroll(scrollRef: RefObject<ScrollView | null>, resultRef?: RefObject<View | null>, key = '') {
  const viewportH = useRef(0);
  const rowRef = useRef<View>(null);
  const pending = useRef<number | null>(null);
  const [floor, setFloor] = useState<{ key: string; height: number } | null>(null);
  const [step, setStep] = useState<{ key: string; n: number; short: number } | null>(null);
  const level = step && step.key === key ? step.n : 0;
  const again = useRef(false);
  const go = (at: number) => scrollRef.current?.scrollTo({ y: at, animated: false });
  const onRowLayout = () => {
    const inner = (scrollRef.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (inner) rowRef.current?.measureLayout(inner as never, (_x, y, _w, h) => {
      const to = retypeRowScrollTarget(y, h, viewportH.current);
      if (to <= 0) return;
      if (!resultRef?.current) { go(to); return; }
      resultRef.current.measureLayout(inner as never, (_bx, boxY) => {
        const at = answeredScrollTarget(to, boxY);
        if (at !== to) {
          pending.current = at;
          setFloor({ key, height: at + viewportH.current });
        } else if (resultBoxCut(to, boxY) && level < 2) {
          again.current = true;
          setFloor(null);
          setStep({ key, n: level + 1, short: missingRoom(to, boxY) });
        }
        go(at);
      }, () => go(to));
    }, () => {});
  };
  // The picture went or came back, or the lines moved closer: measure again. The content has grown to `minHeight`: now the scroller can reach the target.
  const onContentSize = () => {
    if (again.current) {
      again.current = false;
      if (rowRef.current) onRowLayout();
      return;
    }
    if (pending.current === null) return;
    go(pending.current);
    pending.current = null;
  };
  // The viewport also changes after the row showed (the keyboard closes on Enter): measure the row again then.
  const setViewportH = (h: number) => {
    const changed = viewportH.current !== h;
    viewportH.current = h;
    if (!changed || !rowRef.current) return;
    if (level > 0) { again.current = true; setFloor(null); setStep(null); return; }
    onRowLayout();
  };
  return { setViewportH, rowRef, onRowLayout, onContentSize, minHeight: floor && floor.key === key ? floor.height : undefined, tight: level > 0, shrink: level > 0 && step ? step.short : 0, compact: level > 1 };
}
