// The speech drill's data (data/speech/error-drill.json): every item can be drilled (a word, its meaning in every source language the
// Speak tab offers it in, a model sentence, a prewritten Spanish hint), and the file is language content only.
import fs from 'fs';
import path from 'path';

import { loadErrorDrill } from '@/lib/speech/errorDrillData';
import { DRILL_SOURCES } from '@/lib/speech/errorDrill';

const drill = loadErrorDrill();

describe('speech drill data', () => {
  it('has a topic title and at least one item', () => {
    expect(drill.id.length).toBeGreaterThan(0);
    expect(drill.title.trim().length).toBeGreaterThan(0);
    expect(drill.items.length).toBeGreaterThanOrEqual(8);
  });

  it('every item has the word, a meaning in every drill source language, a right answer and a hint; none is empty', () => {
    for (const item of drill.items) {
      expect(item.id.trim()).not.toBe('');
      expect(item.word.trim()).not.toBe('');
      for (const lang of DRILL_SOURCES) expect(item.meaning[lang]?.trim() ?? '').not.toBe('');
      expect(item.answers.length).toBeGreaterThanOrEqual(1);
      for (const answer of item.answers) expect(answer.trim().split(/\s+/).length).toBeGreaterThanOrEqual(3);
      expect(item.hint.trim()).not.toBe('');
    }
  });

  it('the ids are unique and the model sentence (the first answer) holds the word', () => {
    const ids = drill.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of drill.items) {
      const noun = item.word.toLowerCase().replace(/^(el|la|los|las|un|una)\s+/, '');
      expect(item.answers[0].toLowerCase()).toContain(noun);
    }
  });

  it('an item carries language content only: no stray fields (a note, a date, a name)', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'speech', 'error-drill.json'), 'utf8')) as { items: Record<string, unknown>[] };
    const allowed = ['id', 'word', 'meaning', 'answers', 'hint'];
    for (const item of raw.items) expect(Object.keys(item).filter((k) => !allowed.includes(k))).toEqual([]);
  });
});
