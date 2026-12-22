import { existsSync, statSync } from 'fs';
import { join } from 'path';

import de from '@/lib/i18n/de';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import hu from '@/lib/i18n/hu';
import { listenTeaser, listenTitle, listeningItems, quizKeyFor, runKeyFor } from '../listening';

const ROOT = join(__dirname, '..', '..', '..');
const APP = { en, es, de, hu };

describe('German listening stories', () => {
  const items = listeningItems('de');

  it('has one recorded story per level, A1 to C1, in this order', () => {
    expect(items.map((d) => [d.id, d.level])).toEqual([
      ['de-kuchen', 'A1'],
      ['de-platz', 'A2'],
      ['de-trompete', 'B1'],
      ['de-gehalt', 'B2'],
      ['de-hecke', 'C1'],
    ]);
  });

  it.each(items.map((d) => [d.id, d] as const))('%s: recording, ten questions, own keys, an explained phrase', (id, item) => {
    const mp3 = join(ROOT, 'assets', 'listening', `${id}.mp3`);
    expect(existsSync(mp3)).toBe(true);
    expect(statSync(mp3).size).toBeGreaterThan(100_000);
    expect(item.durationSec).toBeGreaterThan(60);
    expect(item.lang).toBe('de');
    expect(item.pairs).toHaveLength(0);
    const questions = item.questions ?? [];
    expect(questions).toHaveLength(10);
    expect(new Set(questions.map((q) => q.id)).size).toBe(10);
    for (const q of questions) {
      expect(new Set(q.options).size).toBe(3);
      expect(q.answer >= 0 && q.answer < 3).toBe(true);
    }
    const notes = questions.filter((q) => q.note);
    expect(notes).toHaveLength(1);
    for (const lang of ['en', 'es', 'de', 'hu']) expect(notes[0].note?.[lang]).toBeTruthy();
    expect(runKeyFor(item)).toBe(`speech-listen-run-${id}`);
    expect(quizKeyFor(item)).toBe(`speech-listen-quiz-${id}`);
  });

  it.each(Object.entries(APP))('has its own title and teaser for every story in the %s app', (_lang, strings) => {
    const sx = strings.speechTab;
    const titles = items.map((d) => listenTitle(d.id, sx));
    const teasers = items.map((d) => listenTeaser(d.id, 'de', sx));
    expect(new Set(titles).size).toBe(5);
    expect(new Set(teasers).size).toBe(5);
    expect(titles).not.toContain(sx.greetTitle);
    expect(teasers).not.toContain(sx.greetTeaser);
  });
});
