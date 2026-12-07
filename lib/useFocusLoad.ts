import { useCallback, useEffect } from 'react';

// Runs a loader every time the screen gains focus (the tab is shown again, a screen above it closed).
// expo-router is read lazily, like lib/screenFeedback.tsx: a test that mocks it without `useFocusEffect`, or
// renders a component bare, gets a plain run-on-mount instead of a crash.
let focusEffect: ((cb: () => void) => void) | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  focusEffect = require('expo-router').useFocusEffect;
} catch {
  focusEffect = undefined;
}

function useMountEffect(cb: () => void) {
  useEffect(cb, [cb]);
}

// Chosen once at module load, so the hooks a component calls never change between renders.
const useRunOnFocus: (cb: () => void) => void = typeof focusEffect === 'function' ? focusEffect : useMountEffect;

/** `load` must have a stable identity (useCallback); it runs on mount and on every refocus. */
export function useFocusLoad(load: () => void | Promise<unknown>) {
  useRunOnFocus(
    useCallback(() => {
      // A failing load must not become an unhandled rejection; the screen keeps what it showed.
      Promise.resolve()
        .then(load)
        .catch((e) => console.warn('useFocusLoad: load failed', e));
    }, [load]),
  );
}
