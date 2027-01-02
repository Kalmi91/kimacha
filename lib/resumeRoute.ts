import { Platform } from 'react-native';

import type { DB } from '@/lib/database';
import { hasLesson } from '@/lib/grammar/syllabus';
import { hasSmallTest } from '@/lib/grammar/levelTestRoute';
import type { Lang } from '@/lib/languagePair';
import { hasSpeaking } from '@/lib/speech/stories';

// The app saves the last resumable place (tab, grammar lesson and its table exercise), and on cold start
// (also when returning from the background, if Android killed the process) steps back to it, so that quitting
// and coming back puts the learner where they were. The level of the Learn tab is already persisted with the
// PCIC level, and the queue is rebuilt from the saved SRS state, so it continues from the same place.
// Not saved: a half-typed answer, the exam / level test / onboarding (their state cannot be resumed).

export const RESUME_GAME_ID = 'app-resume';
const RESUME_ITEM_ID = 'route';
// The web DB lives in memory (lost on reload), so the web build keeps the place in localStorage.
const WEB_KEY = 'kimacha-resume';

// Every tab but Learn ('/'). Sentences, Listening, Speaking, Practice and Community were missing until 2027-01-02: who left the app on one
// of them was put back on another tab.
const TAB_PATHS = new Set(['/course', '/sentences', '/listening', '/speak', '/practice', '/stats', '/community', '/settings']);
/** A tab that is not in the tab bar here (app/(tabs)/_layout.tsx) is not opened. */
const tabHere = (path: string, lang: string): boolean => (path === '/speak' ? hasSpeaking(lang as Lang) : path !== '/community' || Platform.OS === 'web');
// A table group's practice is the deck with its tables (`?tables=a,b`, app/grammar/[topic].tsx); without them it is the whole lesson deck.
const DECK_RE = /^\/grammar\/deck\/([^/?]+)(?:\?tables=(.*))?$/;
const TABLES_RE = /^[^,?&#/\s]+(,[^,?&#/\s]+)*$/;
const LESSON_RE = /^\/grammar\/([^/]+)$/;
const SMALL_TEST_RE = /^\/grammar\/small-test\?level=([a-z0-9]+)$/;

/** The place to save, from the expo-router pathname: the Learn tab ('/'), the other tabs, the grammar lesson and its
 *  table exercise. Every other screen is not resumable: null (the previously saved place stays). */
export function resumablePath(pathname: string, level?: string, tables?: string): string | null {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (p === '/' || p === '') return '/';
  // The grammar Small test: only with its level (the route is `?level=a1`..`c1`), else the learner would land on another level.
  const small = p === '/grammar/small-test' ? (level ?? '').toLowerCase() : SMALL_TEST_RE.exec(p)?.[1];
  if (small !== undefined) return hasSmallTest(small.toUpperCase()) ? `/grammar/small-test?level=${small}` : null;
  if (TAB_PATHS.has(p)) return p;
  const deck = DECK_RE.exec(p);
  if (deck) {
    const group = tables ?? deck[2] ?? '';
    return `/grammar/deck/${deck[1]}${TABLES_RE.test(group) ? `?tables=${group}` : ''}`;
  }
  const lesson = LESSON_RE.exec(p);
  return lesson && lesson[1] !== 'deck' ? p : null;
}

/** The navigation to perform at startup for the saved place (the first step is `replace`, the rest `push`, so that
 *  Back leads to the Grammar list). An empty list = the home screen (Learn) stays: there is no saved place, Learn was the
 *  last one, or the saved place no longer exists (deleted lesson). */
export function resumeSteps(saved: string | null, lang: string): string[] {
  const path = saved ? resumablePath(saved) : null;
  if (!path || path === '/') return [];
  if (TAB_PATHS.has(path)) return tabHere(path, lang) ? [`/(tabs)${path}`] : [];
  if (SMALL_TEST_RE.test(path)) return ['/(tabs)/course', path];
  const deck = DECK_RE.exec(path);
  const topicId = (deck ?? LESSON_RE.exec(path))?.[1];
  if (!topicId || !hasLesson(lang, topicId)) return [];
  return deck ? ['/(tabs)/course', `/grammar/${topicId}`, path] : ['/(tabs)/course', path];
}

export async function loadResumePath(db: DB): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(WEB_KEY);
    const row = (await db.getGameProgress(RESUME_GAME_ID)).find((r) => r.itemId === RESUME_ITEM_ID);
    const path = (row?.data as { path?: unknown } | undefined)?.path;
    return typeof path === 'string' ? path : null;
  } catch {
    return null;
  }
}

export async function saveResumePath(db: DB, path: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(WEB_KEY, path);
      return;
    }
    await db.setGameProgress(RESUME_GAME_ID, RESUME_ITEM_ID, 'saved', { path });
  } catch {
    // Saving the place is a convenience: on error the app starts from the home screen, it must not crash because of it.
  }
}
