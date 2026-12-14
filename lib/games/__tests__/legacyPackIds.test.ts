// An open tab keeps running the OLD web bundle against the NEW content packs (scripts/skew-check.mjs). The old bundle reads every
// lesson its own index lists, so a topic id that a merge removed must stay in the published packs as a hidden legacy entry
// (data/legacy-packs/<pack>/<id>.json, added by scripts/build-web-content.mjs), while the new client never lists it.
// fixtures/packIds-5b28c7c1.json = the pack ids the client before the A2 preterite merge (5b28c7c1) requests.
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { getGrammarSyllabus } from '../../grammar/syllabus';
import { ES_GRAMMAR_INDEX } from '../content/es.index';
import { ES_GRAMMAR_DE } from '../content/es.de.index';
import { ES_GRAMMAR_HU } from '../content/es.hu.index';
import oldIds from './fixtures/packIds-5b28c7c1.json';

const root = join(__dirname, '..', '..', '..');
const LEGACY = ['indefinido-10-verbos', 'indefinido-cambios-raiz'];

describe('legacy topic ids in the web content packs', () => {
  let out: string;
  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'packs-'));
    execFileSync(process.execPath, [join(root, 'scripts', 'build-web-content.mjs'), out], { stdio: 'pipe' });
  });
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('every id the pre-merge client requests is still in the built packs', () => {
    const missing: string[] = [];
    for (const [pack, ids] of Object.entries(oldIds as Record<string, string[]>)) {
      const built = JSON.parse(readFileSync(join(out, 'content', `${pack}.json`), 'utf8')) as Record<string, unknown>;
      for (const id of ids) if (!(id in built)) missing.push(`${pack}/${id}`);
    }
    expect(missing).toEqual([]);
  });

  it('a legacy entry is not also a live lesson', () => {
    const dir = join(root, 'data', 'legacy-packs');
    const live = new Set(ES_GRAMMAR_INDEX.map((e) => e.id));
    for (const pack of readdirSync(dir)) {
      for (const f of readdirSync(join(dir, pack))) expect(live.has(f.slice(0, -5))).toBe(false);
    }
  });

  it('the new client never lists the merged lessons', () => {
    const listed = [
      ...getGrammarSyllabus().map((t) => t.id),
      ...ES_GRAMMAR_INDEX.map((e) => e.id),
      ...Object.keys(ES_GRAMMAR_HU),
      ...Object.keys(ES_GRAMMAR_DE),
    ];
    expect(listed.filter((id) => LEGACY.includes(id))).toEqual([]);
  });
});
