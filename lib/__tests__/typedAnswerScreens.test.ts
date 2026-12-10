// A screen with a typed answer (AnswerInput / useAnswerInput) must read the word aloud and show its result in the
// shared box. Ratchet: gaps listed in typedAnswerScreens.baseline.json are known; a new gap fails, a fixed gap must leave the list.

import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const OWNER = 'components/learn/AnswerInput.tsx';

type Gap = 'read-aloud' | 'result-box';

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const READ_ALOUD = /\b(?:SpeakButton|speakRevealed)\b|\b(?:say|speak|speakAuto|speakSequence)\s*\(/;
const RESULT_BOX = /\b(?:AnswerFeedbackBox|RevealedAnswerBody|PcicRevealedAnswer|ResultBadge)\b/;
const USES_ANSWER_INPUT = /import\s[^;]*?\b(?:AnswerInput|useAnswerInput)\b[^;]*?from\s*['"][^'"]*\/AnswerInput['"]/;

function gapsOf(source: string): Gap[] {
  const src = stripComments(source);
  const gaps: Gap[] = [];
  if (!READ_ALOUD.test(src)) gaps.push('read-aloud');
  if (!RESULT_BOX.test(src)) gaps.push('result-box');
  return gaps;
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

const scoped = ['app', 'components', 'lib']
  .flatMap((d) => walk(path.join(ROOT, d)))
  .map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join('/'), src: fs.readFileSync(f, 'utf8') }))
  .filter((f) => f.rel !== OWNER && USES_ANSWER_INPUT.test(stripComments(f.src)))
  .sort((a, b) => (a.rel < b.rel ? -1 : 1));

const baseline: Record<string, { missing: Gap[]; reason: string }> = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'typedAnswerScreens.baseline.json'), 'utf8')
);

describe('typed-answer screens read aloud and use the shared result box', () => {
  it('the scan is not silently empty', () => {
    expect(scoped.length).toBeGreaterThanOrEqual(20);
  });

  it('no new gap outside the baseline', () => {
    const bad: string[] = [];
    for (const f of scoped) {
      const known = baseline[f.rel]?.missing ?? [];
      for (const g of gapsOf(f.src)) {
        if (known.includes(g)) continue;
        const fix = g === 'read-aloud' ? 'add SpeakButton (or speakRevealed)' : 'use AnswerFeedbackBox';
        bad.push(`${f.rel}: missing ${g}. Fix: ${fix}; or add a baseline entry with a reason in lib/__tests__/typedAnswerScreens.baseline.json`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('no stale baseline entry (the list only shrinks)', () => {
    const stale: string[] = [];
    for (const [rel, entry] of Object.entries(baseline)) {
      const f = scoped.find((s) => s.rel === rel);
      if (!f) {
        stale.push(`${rel}: file is gone or no longer in scope, remove the entry`);
        continue;
      }
      const now = gapsOf(f.src);
      for (const g of entry.missing) if (!now.includes(g)) stale.push(`${rel}: gap ${g} is fixed, remove it from the baseline`);
    }
    expect(stale).toEqual([]);
  });

  it('baseline entries are well formed and sorted', () => {
    const keys = Object.keys(baseline);
    expect(keys).toEqual([...keys].sort());
    for (const [rel, e] of Object.entries(baseline)) {
      expect(e.missing.length).toBeGreaterThan(0);
      expect(e.reason.trim().length).toBeGreaterThan(15);
      expect(/^(TODO|TBD)\b/i.test(e.reason.trim())).toBe(false);
      expect(rel).not.toContain('\\');
    }
  });

  it('app/missed-words.tsx has no gap and no baseline entry', () => {
    const f = scoped.find((s) => s.rel === 'app/missed-words.tsx');
    expect(f).toBeDefined();
    expect(gapsOf(f!.src)).toEqual([]);
    expect(baseline['app/missed-words.tsx']).toBeUndefined();
  });

  it('gapsOf finds both gaps in a bare screen and none in a complete one', () => {
    const bare = `import AnswerInput from '@/components/learn/AnswerInput';\nexport default function S() { return <AnswerInput />; }`;
    expect(gapsOf(bare)).toEqual(['read-aloud', 'result-box']);
    const full = `import AnswerInput from '@/components/learn/AnswerInput';\nexport default function S() { return <><AnswerInput /><SpeakButton /><AnswerFeedbackBox /></>; }`;
    expect(gapsOf(full)).toEqual([]);
    const commented = `import AnswerInput from '@/components/learn/AnswerInput';\n// SpeakButton AnswerFeedbackBox\n/* say(x) ResultBadge */`;
    expect(gapsOf(commented)).toEqual(['read-aloud', 'result-box']);
  });
});
