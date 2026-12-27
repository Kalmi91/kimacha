import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollView, View } from 'react-native';
import { answeredScrollTarget, missingRoom, resultBoxCut, retypeRowScrollTarget } from './dockScrollInsets';

// E148: when the retype row appears below the revealed answer, scroll the card just enough that the whole row shows.
// `resultRef` (set only by the looks) is the result box above the row: the card stops above it instead (answeredScrollTarget),
// and `minHeight` (for the card `key` it was measured on) gives the scroller the room to get there on a short card.
// `tight`: even so the top of the box would be cut, so this card leaves out a right answer's picture, and a
// wrong answer's gets `shrink` dp lower (or goes, AnswerPicture); `compact`: that was not enough (a short phone, two or three
// right answers), so no picture and the lines of the box stand closer. A new viewport takes its
// difference off (or adds it to) what is missing, so the picture does not jump to full size while a strip above the card slides away.
const levelOf = (step: Step, key: string) => (step && step.key === key ? step.n : 0);
type Step = { key: string; n: number; short: number } | null;

export function useRetypeRowScroll(scrollRef: RefObject<ScrollView | null>, resultRef?: RefObject<View | null>, key = '') {
  const viewportH = useRef(0);
  const rowRef = useRef<View>(null);
  const pending = useRef<number | null>(null);
  const [floor, setFloor] = useState<{ key: string; height: number } | null>(null);
  const [step, setStepState] = useState<Step>(null);
  // `wanted` is the last step asked for, `shown` the one on the screen: a measurement counts only when they are the same.
  // `missed`: measure once more when the new step is on the screen (its content may end up as high as before, then no size event comes).
  const wanted = useRef<Step>(null);
  const shown = useRef<Step>(null);
  const missed = useRef(false);
  const setStep = (next: Step) => { wanted.current = next; setStepState(next); };
  const level = levelOf(step, key);
  const again = useRef(false);
  const go = (at: number) => scrollRef.current?.scrollTo({ y: at, animated: false });
  const onRowLayout = () => {
    const inner = (scrollRef.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (inner) rowRef.current?.measureLayout(inner as never, (_x, y, _w, h) => {
      const to = retypeRowScrollTarget(y, h, viewportH.current);
      if (to <= 0) return;
      if (!resultRef?.current) { go(to); return; }
      resultRef.current.measureLayout(inner as never, (_bx, boxY) => {
        if (wanted.current !== shown.current) { missed.current = true; return; }
        const at = answeredScrollTarget(to, boxY);
        const now = levelOf(shown.current, key);
        if (at !== to) {
          pending.current = at;
          setFloor({ key, height: at + viewportH.current });
        } else if (resultBoxCut(to, boxY) && now < 2) {
          again.current = true;
          missed.current = true;
          setFloor(null);
          setStep({ key, n: now + 1, short: now > 0 && shown.current ? shown.current.short : missingRoom(to, boxY) });
        }
        go(at);
      }, () => go(to));
    }, () => {});
  };
  useEffect(() => {
    shown.current = step;
    if (missed.current) {
      missed.current = false;
      if (rowRef.current) onRowLayout();
    }
  });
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
    const grown = h - viewportH.current;
    viewportH.current = h;
    if (!grown || !rowRef.current) return;
    const last = wanted.current;
    if (last && levelOf(last, key) > 0) {
      again.current = true;
      missed.current = true;
      setFloor(null);
      setStep(last.short > grown ? { key, n: 1, short: last.short - grown } : null);
      return;
    }
    onRowLayout();
  };
  return { setViewportH, rowRef, onRowLayout, onContentSize, minHeight: floor && floor.key === key ? floor.height : undefined, tight: level > 0, shrink: level > 0 && step ? step.short : 0, compact: level > 1 };
}
