// FB853 / FB854 / FB855: three content items that gave the learner too little to answer or showed the wrong prompt.

import { readFileSync } from 'fs';
import { join } from 'path';
import { lessonFor } from '../syllabus';
import { wordCellsWithHu } from '../tableDeck';

const ROOT = join(__dirname, '..', '..', '..', 'data');
const readJson = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

describe('FB853: a nevutok choice item says whom the pronoun form refers to', () => {
  const items = readJson('games/grammar/hu/nevutok.json').items as { id: string; sentence?: string; options?: string[]; correct?: number }[];
  const choice = items.filter((it) => it.id.startsWith('nevutok-c'));
  // the options are one postposition with different person endings (mellettem / melletted / mellette); when one of them
  // is the plain postposition (Péter mellett) the noun in the sentence decides and no person is needed
  const sharesStem = (o: string[]) => o.every((x) => x.toLowerCase().slice(0, 4) === o[0].toLowerCase().slice(0, 4));
  const needsPerson = choice.filter(
    (it) => sharesStem(it.options!) && !it.options!.some((o) => it.options!.includes(o + 'e'))
  );
  const cue = (s: string) => /,|\b(én|te|ő|mi|ti|ők)\b/i.test(s.replace(/___/g, ''));

  it('every person-form item has a cue (a pronoun or a clause that names the person)', () => {
    expect(needsPerson.length).toBeGreaterThanOrEqual(5);
    expect(needsPerson.filter((it) => !cue(it.sentence!)).map((it) => it.id)).toEqual([]);
  });
});

describe('FB854: the English sentence of orvosnő says the doctor is a woman', () => {
  it('sentence_en names the sex like the Hungarian word does', () => {
    const w = (readJson('words/hu/a2.json') as { id: number; sentence_en: string }[]).find((x) => x.id === 20071)!;
    expect(w.sentence_en).toMatch(/woman|female/i);
  });
});

describe('FB855: a glossary card of a proper noun asks for the word, not for a description', () => {
  it.each([
    ['present_perfect_vs_past', 'glossary::spain', 'Spanyolország'],
    ['present_perfect_vs_past', 'glossary::london', 'London'],
    ['passive_voice', 'glossary::italy', 'Olaszország'],
  ])('%s %s asks %s in Hungarian', (topic, id, hu) => {
    const card = wordCellsWithHu(lessonFor('en', topic), 'en').find((c) => c.id === id);
    expect(card).toBeTruthy();
    expect(card!.hu).toContain(hu);
  });
});
