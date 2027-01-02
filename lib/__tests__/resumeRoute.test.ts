// the app saves the last resumable place and returns to it on a cold start.

import { readdirSync } from 'fs';
import { join } from 'path';

import { getDb } from '@/lib/database';
import { hasLesson, syllabusForLevel } from '@/lib/grammar/syllabus';
import { loadResumePath, resumablePath, resumeSteps, saveResumePath, RESUME_GAME_ID } from '../resumeRoute';

const lessonId = syllabusForLevel('A1', 'es').find((t) => hasLesson('es', t.id))!.id;

describe('resumablePath', () => {
  it('the Learn tab, the other tabs, the lesson and its table drill can be resumed', () => {
    expect(resumablePath('/')).toBe('/');
    expect(resumablePath('/course')).toBe('/course');
    expect(resumablePath('/stats')).toBe('/stats');
    expect(resumablePath('/settings')).toBe('/settings');
    expect(resumablePath(`/grammar/${lessonId}`)).toBe(`/grammar/${lessonId}`);
    expect(resumablePath(`/grammar/deck/${lessonId}`)).toBe(`/grammar/deck/${lessonId}`);
  });

  it('the exam, the placement test, onboarding and the other screens cannot be resumed', () => {
    for (const p of ['/exam', '/mock-exam', '/placement', '/onboarding', '/themes', '/theme-mix', '/credits', '/mistakes', '/grammar', '/grammar/deck', '/nincs']) {
      expect(resumablePath(p)).toBeNull();
    }
  });
});

describe('resumeSteps', () => {
  it('saved tab: goes to the tab', () => {
    expect(resumeSteps('/course', 'es')).toEqual(['/(tabs)/course']);
    expect(resumeSteps('/stats', 'es')).toEqual(['/(tabs)/stats']);
    expect(resumeSteps('/settings', 'es')).toEqual(['/(tabs)/settings']);
  });

  // Kálmán 2027-01-02: "I left from Sentences and it did not put me back there"
  it('every tab of the tab bar is come back to', () => {
    const tabs = readdirSync(join(__dirname, '../../app/(tabs)')).filter((f) => f.endsWith('.tsx') && !['_layout.tsx', 'index.tsx', 'exam-tab.tsx', 'community.tsx'].includes(f)).map((f) => `/${f.replace('.tsx', '')}`);
    expect(tabs).toContain('/sentences');
    for (const tab of tabs) {
      expect(resumablePath(tab)).toBe(tab);
      expect(resumeSteps(tab, 'es')).toEqual([`/(tabs)${tab}`]);
    }
  });

  it('a tab that is not there is not opened', () => {
    expect(resumeSteps('/community', 'es')).toEqual([]); // the web only
    expect(resumeSteps('/speak', 'es')).toEqual(['/(tabs)/speak']);
  });

  it('saved lesson: goes to the Grammar list, puts the lesson on it (Back leads to the list)', () => {
    expect(resumeSteps(`/grammar/${lessonId}`, 'es')).toEqual(['/(tabs)/course', `/grammar/${lessonId}`]);
  });

  it('saved table drill: list, lesson, drill', () => {
    expect(resumeSteps(`/grammar/deck/${lessonId}`, 'es')).toEqual(['/(tabs)/course', `/grammar/${lessonId}`, `/grammar/deck/${lessonId}`]);
  });

  it('invalid / missing / Learn place: no navigation, the home screen (Learn) stays', () => {
    expect(resumeSteps(null, 'es')).toEqual([]);
    expect(resumeSteps('/', 'es')).toEqual([]);
    expect(resumeSteps('/exam', 'es')).toEqual([]);
    expect(resumeSteps('semmi', 'es')).toEqual([]);
    // deleted / unknown lesson
    expect(resumeSteps('/grammar/nincs-ilyen-lecke', 'es')).toEqual([]);
    expect(resumeSteps('/grammar/deck/nincs-ilyen-lecke', 'es')).toEqual([]);
  });
});

describe('grammar small test', () => {
  it('saving the small-test path keeps its level', () => {
    expect(resumablePath('/grammar/small-test', 'a2')).toBe('/grammar/small-test?level=a2');
    expect(resumablePath('/grammar/small-test?level=b1')).toBe('/grammar/small-test?level=b1');
  });

  it('resuming a saved small test leads back to /grammar/small-test?level=<level>', () => {
    expect(resumeSteps('/grammar/small-test?level=a2', 'es')).toEqual(['/(tabs)/course', '/grammar/small-test?level=a2']);
  });
});

describe('a table group practice', () => {
  const deck = `/grammar/deck/${lessonId}`;

  it('the saved place keeps the group tables', () => {
    expect(resumablePath(deck, undefined, 'tabla-1,tabla-2')).toBe(`${deck}?tables=tabla-1,tabla-2`);
    expect(resumablePath(`${deck}?tables=tabla-1,tabla-2`)).toBe(`${deck}?tables=tabla-1,tabla-2`);
  });

  it('without tables, or with an unusable value, it is the whole deck', () => {
    for (const tables of [undefined, '', ',', 'a&level=b1', 'a/b', 'a?b', 'a#b']) expect(resumablePath(deck, undefined, tables)).toBe(deck);
  });

  it('a tables param on another screen is not saved', () => {
    expect(resumablePath('/course', undefined, 'tabla-1')).toBe('/course');
    expect(resumablePath(`/grammar/${lessonId}`, undefined, 'tabla-1')).toBe(`/grammar/${lessonId}`);
  });

  it('resuming: list, lesson (without the group), the group; a deleted lesson does not navigate', () => {
    expect(resumeSteps(`${deck}?tables=tabla-1,tabla-2`, 'es')).toEqual(['/(tabs)/course', `/grammar/${lessonId}`, `${deck}?tables=tabla-1,tabla-2`]);
    expect(resumeSteps('/grammar/deck/nincs-ilyen-lecke?tables=tabla-1', 'es')).toEqual([]);
  });
});

describe('save and read back', () => {
  beforeEach(async () => {
    await getDb().resetGameProgress(RESUME_GAME_ID);
  });

  it('null without a save', async () => {
    expect(await loadResumePath(getDb())).toBeNull();
  });

  it('the saved place can be read back, a newer one overwrites', async () => {
    await saveResumePath(getDb(), '/course');
    expect(await loadResumePath(getDb())).toBe('/course');
    await saveResumePath(getDb(), `/grammar/${lessonId}`);
    expect(await loadResumePath(getDb())).toBe(`/grammar/${lessonId}`);
  });
});
