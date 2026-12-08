// Feedback row 826 (conectores-basicos): the order of cause and result is described in
// reading order ("first the reason, then the result"), never as "the reason, after the result"
// or "the result, after the reason". This scans every string (keys and values) of the grammar
// lesson files, English source and the hu / de overlays.
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..', '..', 'data', 'games');
const DIRS = ['grammar', 'grammar-hu', 'grammar-de'];

const BANNED: RegExp[] = [
  /\bafter (the|a) (reason|result)\b/i,
  /\bdespués (del resultado|de (la|una) razón)\b/i,
  /\baz (ok|eredmény) után\b/i,
  /okot követő eredmény/i,
  /nach dem Ergebnis/i,
  /nach einem schon genannten Grund/i,
  /(steht|stehen|kommt|nennt[^.]*) nach dem Grund/i,
];

function strings(node: unknown, out: string[]): void {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => strings(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      out.push(k);
      strings(v, out);
    }
  }
}

function jsonFiles(dir: string): string[] {
  const res: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...jsonFiles(p));
    else if (e.name.endsWith('.json')) res.push(p);
  }
  return res;
}

describe('cause and result are described in reading order', () => {
  it('no grammar string says "after the reason" / "after the result" (en, es, hu, de)', () => {
    const hits: string[] = [];
    for (const d of DIRS) {
      for (const file of jsonFiles(path.join(ROOT, d))) {
        const all: string[] = [];
        strings(JSON.parse(fs.readFileSync(file, 'utf8')), all);
        for (const s of all) {
          if (BANNED.some((re) => re.test(s))) {
            hits.push(`${path.relative(ROOT, file)}: ${s.slice(0, 80)}`);
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
