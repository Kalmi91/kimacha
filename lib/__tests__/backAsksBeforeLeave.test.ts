// A screen in app/ (or components/grammar/) with a leave question (its ✕ asks "Leave ...?" with a "Keep going" choice) must also handle Android's
// hardware Back, so that Back asks the same question instead of leaving and losing the progress. Ratchet: the screens in
// backAsksBeforeLeave.baseline.json are known gaps; a new gap fails, a fixed gap must leave the list, and no new screen
// may join the list. Pattern: typedAnswerScreens.test.ts.

import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');

// The only screens the baseline may hold; it shrinks as they are fixed and never grows.
const MAY_STAY_ON_BASELINE = ['app/grammar/random.tsx', 'app/grammar/tense-drill.tsx'];

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

// The leave question: its title or its "Keep going" button, read from the i18n strings (s.exam.keepGoing, s.placement.leaveTitle, ...).
const LEAVE_QUESTION = /\.(?:leaveTitle|keepGoing)\b/;
// Back handled: the shared hook (lib/useBackAsksBeforeLeave.ts) or an own hardwareBackPress listener (app/mock-exam.tsx).
const HANDLES_BACK = /\buseBackAsksBeforeLeave\s*\(|BackHandler\.addEventListener\(\s*['"]hardwareBackPress['"]/;

function hasLeaveQuestion(source: string): boolean {
  return LEAVE_QUESTION.test(stripComments(source));
}

function handlesBack(source: string): boolean {
  return HANDLES_BACK.test(stripComments(source));
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__' || e.name === 'node_modules') continue;
      out.push(...walk(p));
    } else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

// app/ and components/grammar/ (the lesson test is a component of app/grammar/[topic].tsx with its own leave question).
const scoped = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'components', 'grammar'))]
  .map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join('/'), src: fs.readFileSync(f, 'utf8') }))
  .filter((f) => hasLeaveQuestion(f.src))
  .sort((a, b) => (a.rel < b.rel ? -1 : 1));

const baseline: Record<string, { reason: string }> = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'backAsksBeforeLeave.baseline.json'), 'utf8'),
);

describe('a hardware Back on a screen with a leave question asks first', () => {
  it('the scan is not silently empty', () => {
    expect(scoped.length).toBeGreaterThanOrEqual(5);
  });

  it('no new gap outside the baseline', () => {
    const bad = scoped
      .filter((f) => !handlesBack(f.src) && !baseline[f.rel])
      .map((f) => `${f.rel}: has a leave question but a hardware Back leaves without asking. Fix: call useBackAsksBeforeLeave (lib/useBackAsksBeforeLeave.ts)`);
    expect(bad).toEqual([]);
  });

  it('no stale baseline entry (the list only shrinks)', () => {
    const stale: string[] = [];
    for (const rel of Object.keys(baseline)) {
      const f = scoped.find((s) => s.rel === rel);
      if (!f) stale.push(`${rel}: file is gone or has no leave question, remove the entry`);
      else if (handlesBack(f.src)) stale.push(`${rel}: Back is handled now, remove it from the baseline`);
    }
    expect(stale).toEqual([]);
  });

  it('no screen joins the baseline', () => {
    expect(Object.keys(baseline).filter((rel) => !MAY_STAY_ON_BASELINE.includes(rel))).toEqual([]);
  });

  it('baseline entries are well formed and sorted', () => {
    const keys = Object.keys(baseline);
    expect(keys).toEqual([...keys].sort());
    for (const [rel, e] of Object.entries(baseline)) {
      expect(e.reason.trim().length).toBeGreaterThan(15);
      expect(/^(TODO|TBD)\b/i.test(e.reason.trim())).toBe(false);
      expect(rel).not.toContain('\\');
    }
  });

  it('the level exam, the placement test and the practice exam handle Back and are not on the baseline', () => {
    for (const rel of ['app/exam.tsx', 'app/mock-exam.tsx', 'app/placement.tsx']) {
      const f = scoped.find((s) => s.rel === rel);
      expect(f).toBeDefined();
      expect(handlesBack(f!.src)).toBe(true);
      expect(baseline[rel]).toBeUndefined();
    }
  });

  it('the mixed grammar round, the tense drill and the lesson test handle Back and are not on the baseline', () => {
    for (const rel of ['app/grammar/random.tsx', 'app/grammar/tense-drill.tsx', 'components/grammar/LessonTest.tsx']) {
      const f = scoped.find((s) => s.rel === rel);
      expect(f).toBeDefined();
      expect(handlesBack(f!.src)).toBe(true);
      expect(baseline[rel]).toBeUndefined();
    }
  });

  it('the detectors see a leave question and a Back handler, and ignore comments', () => {
    const bare = `export default function S() { return <ExamButton label={s.exam.keepGoing} />; }`;
    expect(hasLeaveQuestion(bare)).toBe(true);
    expect(handlesBack(bare)).toBe(false);
    expect(hasLeaveQuestion(`const x = <Text>{s.placement.leaveTitle}</Text>;`)).toBe(true);
    expect(handlesBack(`useBackAsksBeforeLeave(phase === 'running', setLeaving);`)).toBe(true);
    expect(handlesBack(`BackHandler.addEventListener('hardwareBackPress', () => backRef.current());`)).toBe(true);
    const commented = `// s.exam.keepGoing useBackAsksBeforeLeave(x, y)\n/* BackHandler.addEventListener('hardwareBackPress', f) */`;
    expect(hasLeaveQuestion(commented)).toBe(false);
    expect(handlesBack(commented)).toBe(false);
  });
});
