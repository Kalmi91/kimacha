import { createContext, useContext, useEffect, useId, useMemo, useState, type ComponentProps, type ReactNode } from 'react';

import FeedbackButton from '@/components/FeedbackModal';

// The 💬 button is mounted once per screen frame, not by every screen. A screen only says which card it is on
// (<ScreenFeedback level languagePair currentCard />, plus placement where it sits in the screen's own row); the frame
// (<ScreenFeedbackFrame>, wired into the root stack's and the tab navigator's screenLayout) draws the one button
// from the newest card registered in it, in the screen's top right corner (the Learn card's button, the one standard
// place; there is no floating / draggable button any more). A screen in a nested stack (grammar, mistakes) registers into the same
// frame as the screen under it: the top one wins, and it hands the button back when it closes.
//
// `placement="inline"` is the exception: that button sits in the screen's own row, so ScreenFeedback renders it in
// place. Where no frame wraps the screen (jest renders the screens bare) it renders the button in place too.
export type ScreenFeedbackCard = ComponentProps<typeof FeedbackButton>;

interface Registry {
  set: (id: string, card: ScreenFeedbackCard) => void;
  clear: (id: string) => void;
}

const ScreenFeedbackContext = createContext<Registry | null>(null);

// A screen under another one stays mounted in the stack (on web it stays visible too), so its frame must not draw its
// corner button then. No navigation context (jest renders bare, or a mock without the hook): counts as focused.
// expo-router is read lazily: jest cannot load the real package, so tests that do not mock it fall back to "focused".
let useIsFocused: (() => boolean) | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useIsFocused = require('expo-router').useIsFocused;
} catch {
  useIsFocused = undefined;
}
function useScreenFocused(): boolean {
  if (typeof useIsFocused !== 'function') return true;
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

export function ScreenFeedbackFrame({ children }: { children: ReactNode }) {
  const focused = useScreenFocused();
  const [entries, setEntries] = useState<{ id: string; card: ScreenFeedbackCard }[]>([]);
  const registry = useMemo<Registry>(
    () => ({
      set: (id, card) =>
        setEntries((all) => (all.some((e) => e.id === id) ? all.map((e) => (e.id === id ? { id, card } : e)) : [...all, { id, card }])),
      clear: (id) => setEntries((all) => all.filter((e) => e.id !== id)),
    }),
    [],
  );
  const top = entries[entries.length - 1];
  return (
    <ScreenFeedbackContext.Provider value={registry}>
      {children}
      {top && focused ? <FeedbackButton key={top.id} {...top.card} /> : null}
    </ScreenFeedbackContext.Provider>
  );
}

export default function ScreenFeedback(props: ScreenFeedbackCard) {
  const registry = useContext(ScreenFeedbackContext);
  const id = useId();
  const { placement = 'corner', level, languagePair, currentCard } = props;
  const hosted = registry !== null && placement !== 'inline';

  // Screens of a nested stack share one frame, so a screen under another one (not focused) takes its entry back out.
  const focused = useScreenFocused();
  useEffect(() => {
    if (!registry) return;
    if (!hosted || !focused) {
      registry.clear(id);
      return;
    }
    registry.set(id, { placement, level, languagePair, currentCard });
  }, [registry, hosted, focused, id, placement, level, languagePair, currentCard]);
  useEffect(() => {
    if (!registry) return;
    return () => registry.clear(id);
  }, [registry, id]);

  return hosted ? null : <FeedbackButton {...props} />;
}
