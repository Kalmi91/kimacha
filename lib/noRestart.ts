import { useEffect } from 'react';

// What is open on a tab and would be lost if the app restarted itself for an update (lib/selfUpdate.ts): an exercise, a story, a
// talk. The rounds of the other tabs are saved and come back by themselves; a stack screen never restarts.
let open = 0;

export const somethingOpen = (): boolean => open > 0;

/** While the component is on the screen, the app does not restart itself. */
export function useNoRestart(): void {
  useEffect(() => {
    open++;
    return () => void open--;
  }, []);
}
