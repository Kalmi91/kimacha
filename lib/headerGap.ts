// Where the focused tab's header ends in front of the feedback button, for the usage messages (components/UsageToast.tsx).
// Every tab header adds its own (lib/feedbackHeader.tsx); the tabs stay mounted, so the focused one is asked for only when a
// message needs the place.
import type { View } from 'react-native';

type HeaderGap = { view: () => View | null; isFocused: () => boolean };
/** `end`: where the feedback button starts, from the left. */
export type HeaderRow = { end: number; y: number; height: number };

const gaps = new Set<HeaderGap>();

export function addHeaderGap(gap: HeaderGap): () => void {
  gaps.add(gap);
  return () => {
    gaps.delete(gap);
  };
}

/** The focused header's row, relative to `origin`; null when the screen has none. */
export function measureHeaderRow(origin: View | null, done: (row: HeaderRow | null) => void): void {
  const gap = [...gaps].find((g) => g.isFocused())?.view();
  if (!gap || !origin) {
    done(null);
    return;
  }
  origin.measureInWindow((ox, oy) => {
    gap.measureInWindow((x, y, width, height) => done(height > 0 ? { end: x + width - ox, y: y - oy, height } : null));
  });
}
