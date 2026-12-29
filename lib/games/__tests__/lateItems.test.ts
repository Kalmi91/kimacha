// The published web packs hide the rewrite tasks with a form that a bundle up to 4.3.6 does not know (an open tab keeps its old
// bundle and would crash on them), and the new bundle puts them back in the same places.
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { withLateItems } from '../content/webPacks';

const root = join(__dirname, '..', '..', '..');
// the forms in the 4.3.6 bundle
const OLD = new Set(
  (
    'presente indefinido imperfecto perfecto futuro-simple ir-a condicional subjuntivo-presente imperativo-negativo ' +
    'pluscuamperfecto subjuntivo-perfecto futuro-condicional-perfecto en-statement en-negative en-question en-i-you-we-they en-he-she-it'
  ).split(' '),
);
type Lesson = { topic?: string; items: { id: string; tense?: { from: string; to: string } }[]; itemsNew?: unknown[] };

describe('new rewrite tasks in the web content packs', () => {
  let out: string;
  const pack = (name: string) => JSON.parse(readFileSync(join(out, 'content', `${name}.json`), 'utf8')) as Record<string, Lesson>;
  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'packs-'));
    execFileSync(process.execPath, [join(root, 'scripts', 'build-web-content.mjs'), out], { stdio: 'pipe' });
  });
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('an old bundle never meets a form that it does not know', () => {
    const unknown = readdirSync(join(out, 'content'))
      .filter((f) => f !== 'word-art.json')
      .flatMap((f) => Object.values(pack(f.slice(0, -5))))
      .flatMap((lesson) => lesson.items ?? [])
      .filter((item) => item.tense && !(OLD.has(item.tense.from) && OLD.has(item.tense.to)));
    expect(unknown.map((item) => item.id)).toEqual([]);
  });

  it('the new bundle gets every Spanish lesson back exactly as it is in the repo', () => {
    const built = pack('grammar-es');
    const dir = join(root, 'data', 'games', 'grammar', 'es');
    let hidden = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const lesson = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Lesson;
      const published = built[lesson.topic ?? f.slice(0, -5)];
      hidden += published.itemsNew?.length ?? 0;
      expect(withLateItems(published)).toEqual(lesson);
    }
    expect(hidden).toBeGreaterThan(0);
  });
});
