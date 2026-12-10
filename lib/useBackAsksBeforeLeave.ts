import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

// Android's hardware Back on a screen whose ✕ asks before leaving does what the ✕ does: while `asks` is true it opens
// the leave question, and Back on the question closes it again (keep going), so the progress is not lost. Elsewhere
// (`asks` false: intro, result) Back is left to the navigator. `setLeaving` is the screen's leave-question state setter.
// The pattern of app/mock-exam.tsx; the gate is lib/__tests__/backAsksBeforeLeave.test.ts.
export function useBackAsksBeforeLeave(asks: boolean, setLeaving: (update: (leaving: boolean) => boolean) => void): void {
  const backRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    backRef.current = () => {
      if (!asks) return false;
      setLeaving((l) => !l);
      return true;
    };
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, []);
}
