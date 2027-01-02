import { useEffect, useRef, useState } from 'react';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';

import { getDb } from '@/lib/database';
import { loadResumePath, resumablePath, resumeSteps, saveResumePath } from '@/lib/resumeRoute';
import { launchedByTap } from '@/lib/speech/chat/tap';
import { talkAvailable } from '@/lib/speech/talk/config';

const ARRIVE_MS = 3000;

// On cold start it steps to the saved place (only if onboarding is done and the app started on the home screen), then saves every resumable
// screen change. Saving starts AFTER the restore has FINISHED, and the starting point of the restoring navigation
// (the Learn home screen) is not written to the saved place before the navigation has arrived: otherwise the
// home screen would overwrite the saved place. `onboardingDone` is null while the startup check is running.
// `settled`: the restoring is over; `arrived`: the saved place is also on screen (until then the loading cat covers the Learn tab).
export function useAppResume(onboardingDone: boolean | null): { settled: boolean; arrived: boolean } {
  const pathname = usePathname();
  const { level, tables } = useGlobalSearchParams<{ level?: string; tables?: string }>();
  const [settled, setSettled] = useState(false);
  const [arrived, setArrived] = useState(false);
  const pathRef = useRef(pathname);
  const skipPath = useRef<string | null>(null);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (onboardingDone === null) return;
    let alive = true;
    (async () => {
      // Only an app started on the home screen (Learn, '/') is restored; one started with a deep link / on another route is not.
      // A start by a tap on María's notification goes to her chat instead (app/_layout.tsx).
      const byTap = onboardingDone && talkAvailable() && (await launchedByTap(getDb()));
      if (onboardingDone && !byTap && pathRef.current === '/') {
        const db = getDb();
        const lang = (await db.getOnboarding())?.target ?? 'es';
        const steps = resumeSteps(await loadResumePath(db), lang);
        if (steps.length > 0) skipPath.current = pathRef.current;
        steps.forEach((href, i) => (i === 0 ? router.replace(href as never) : router.push(href as never)));
      }
      if (alive) setSettled(true);
    })();
    return () => {
      alive = false;
    };
  }, [onboardingDone]);

  useEffect(() => {
    if (!settled) return;
    if (skipPath.current !== null) {
      if (pathname === skipPath.current) {
        // a place that never opens must not leave the learner behind the cat
        const giveUp = setTimeout(() => setArrived(true), ARRIVE_MS);
        return () => clearTimeout(giveUp);
      }
      skipPath.current = null;
    }
    setArrived(true);
    const path = resumablePath(pathname, typeof level === 'string' ? level : undefined, typeof tables === 'string' ? tables : undefined);
    if (path) void saveResumePath(getDb(), path);
  }, [pathname, level, tables, settled]);

  return { settled, arrived };
}
