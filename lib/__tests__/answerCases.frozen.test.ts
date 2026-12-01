// FROZEN: answerCases.frozen.jsonl is append-only (scripts/frozen-check.mjs). This test replays every line against the
// current answer checkers. A failing line means the checker changed behavior; fix the code, not the line.

import fs from 'node:fs';
import path from 'node:path';

import { strictAnswerMatch, type MatchOptions } from '../answerMatch';
import { isWriteAnswerRight } from '../grammar/writeAnswer';

interface Case {
  id: string;
  checker: 'strict' | 'write';
  typed: string;
  expected: string;
  accept?: string[];
  opts: MatchOptions;
  right: boolean;
  since: string;
  source: string;
}

const lines = fs
  .readFileSync(path.join(__dirname, 'answerCases.frozen.jsonl'), 'utf8')
  .split('\n')
  .filter((l) => l.trim() !== '');
const cases: Case[] = lines.map((l) => JSON.parse(l) as Case);

function replay(c: Case): boolean {
  if (c.checker === 'write') return isWriteAnswerRight(c.typed, { es: c.expected, accept: c.accept }, c.opts.strictAccents === true);
  return strictAnswerMatch(c.typed, c.expected, c.opts);
}

describe('answerCases.frozen.jsonl', () => {
  it('has only parseable lines with unique ids', () => {
    expect(cases).toHaveLength(lines.length);
    const ids = cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of cases) {
      expect(['strict', 'write']).toContain(c.checker);
      expect(typeof c.right).toBe('boolean');
    }
  });

  it.each(cases.map((c) => [c.id, c] as const))('%s', (_id, c) => {
    expect(replay(c)).toBe(c.right);
  });
});
