// The empty stretch between the title and the feedback button of the focused tab's header, for the "+1 minute" message
// (components/UsageToast.tsx). Every tab header adds its own (lib/feedbackHeader.tsx); the tabs stay mounted, so the
// focused one is asked for only when a message needs the place.
import type { View } from 'react-native';

// `inTitle`: the gap of a title that fills the header itself (lib/feedbackHeader.tsx HeaderTitleGap); it wins over the one
// in front of the feedback button, which has no room left then.
type HeaderGap = { view: () => View | null; isFocused: () => boolean; inTitle?: boolean };
export type GapRect = { x: number; y: number; width: number; height: number };

const gaps = new Set<HeaderGap>();

export function addHeaderGap(gap: HeaderGap): () => void {
  gaps.add(gap);
  return () => {
    gaps.delete(gap);
  };
}

/** The focused header's gap, relative to `origin`; null when there is none. */
export function measureHeaderGap(origin: View | null, done: (rect: GapRect | null) => void): void {
  const focused = [...gaps].filter((g) => g.isFocused());
  const gap = (focused.find((g) => g.inTitle) ?? focused[0])?.view();
  if (!gap || !origin) {
    done(null);
    return;
  }
  origin.measureInWindow((ox, oy) => {
    gap.measureInWindow((x, y, width, height) => done(width > 0 ? { x: x - ox, y: y - oy, width, height } : null));
  });
}
