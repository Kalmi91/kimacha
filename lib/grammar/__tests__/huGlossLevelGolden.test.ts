// Golden fixture for tap-to-translate in the Hungarian lessons: tokens of real hu lessons with HAND-CHECKED expectations (class at the
// lesson's level, the level of the lemma's card, the lemma's card, the meaning). The levels and meanings come from the word deck
// (data/words/hu a0-c1.json) and from data/games/grammar-forms/hu.json, not from glossLevel.ts, so a change of the rule that moves a token
// shows up here. A row's sentence must be a real text of its lesson.
import { getGrammarTopic } from '@/lib/games/content';
import { normalizeWordToken, type Level } from '@/data/words';
import { resolveGloss } from '@/lib/games/gloss';
import { formGlosses } from '@/lib/grammar/formGlosses';
import { classifyToken, lessonLevelFor, tokenFactsOf } from '@/lib/grammar/glossLevel';
import { huCardOf } from '@/lib/grammar/huLevel';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

type Cls = 'tappable' | 'plain' | 'name';
// [lesson, sentence, token, class, level of the lemma (undefined = no card), the lemma's card (headword), en meaning (undefined = not checked)]
const GOLD: [string, string, string, Cls, Level | undefined, string | undefined, string?][] = [
  // A1 lesson: A1 words tappable (a deck A0 word counts as A1), names plain
  ['lenni-van', 'Te tanár ___, én diák vagyok.', 'tanár', 'tappable', 'A1', 'a tanár', 'the teacher'],
  ['lenni-van', 'Te tanár ___, én diák vagyok.', 'diák', 'tappable', 'A1', 'a diák', 'the student'],
  ['lenni-van', 'Te tanár ___, én diák vagyok.', 'én', 'tappable', 'A1', 'én', 'I'],
  ['lenni-van', 'Szia, Kati ___. Te ki vagy?', 'Szia', 'tappable', 'A1', 'szia', 'hello (informal, all-day)'],
  ['lenni-van', 'Szia, Kati ___. Te ki vagy?', 'ki', 'tappable', 'A1', 'ki', 'who'],
  ['lenni-van', 'Szia, Kati ___. Te ki vagy?', 'Kati', 'name', undefined, undefined],
  ['lenni-van', 'Anna és Péter otthon ___.', 'otthon', 'tappable', 'A1', 'otthon', 'at home'],
  ['lenni-van', 'Anna és Péter otthon ___.', 'és', 'tappable', 'A1', 'és', 'and'],
  ['lenni-van', 'Anna és Péter otthon ___.', 'Péter', 'name', undefined, undefined],
  ['kerdoszavak', 'Hol laksz?', 'Hol', 'tappable', 'A1', 'hol', 'where'],
  // A2 lessons: the A1 words are plain, an inflected form of an A1 verb is plain, an A2 word is tappable
  ['mult-ido', 'Szia, Kati! Hol ___ tegnap?', 'tegnap', 'plain', 'A1', 'tegnap', 'yesterday'],
  ['mult-ido', 'Szia, Kati! Hol ___ tegnap?', 'Hol', 'plain', 'A1', 'hol'],
  ['mult-ido', 'Péter írt egy e-mailt.', 'e-mailt', 'tappable', 'A2', 'email', 'email'], // the deck has no e-mail card: authored in grammar-forms/hu.json
  ['mult-ido', 'Péter írt egy e-mailt.', 'Péter', 'name', undefined, undefined],
  ['felteteles-mod', 'Péter, ___ egy teát? (innál)', 'teát', 'plain', 'A1', 'a tea'],
  ['felteteles-mod', 'Jó napot! ___ egy kávét.', 'kávét', 'plain', 'A1', 'kávét'],
  ['mutato-nevmasok', 'Abban az autóban alszik a kutya.', 'alszik', 'plain', 'A1', 'alszik / aludni'], // the base verb is an A1 card
  ['mutato-nevmasok', 'Abban az autóban alszik a kutya.', 'kutya', 'plain', 'A1', 'a kutya'], // the deck card is A0, a lesson counts it as A1,
  // B1 lessons: A1 forms of irregular verbs and A1 nouns are plain, a B1 word is tappable
  ['rendhagyo-igek', 'Anna tegnap a boltban új táskát ___, mert a régi kicsi volt.', 'táskát', 'plain', 'A1', 'a táska'],
  ['rendhagyo-igek', 'Anna tegnap a boltban új táskát ___, mert a régi kicsi volt.', 'volt', 'plain', 'A1', undefined],
  ['rendhagyo-igek', 'Anna és Péter tavaly nyáron Mexikóvárosba ___, és egy hétig ott maradtak.', 'Mexikóvárosba', 'name', undefined, undefined],
  ['muvelteto', 'Holnap elmegyek a fodrászhoz, mert ___ a hajam.', 'fodrászhoz', 'plain', 'A1', 'a fodrász'],
  ['muvelteto', 'Holnap elmegyek a fodrászhoz, mert ___ a hajam.', 'elmegyek', 'plain', 'A1', undefined],
  ['muvelteto', 'Hozatjuk az ebédet az irodába.', 'irodába', 'plain', 'A1', undefined],
  ['szemelyragos-esetek', 'Te mindig rám gondolsz, én pedig mindig ___ gondolok.', 'mindig', 'plain', 'A1', 'mindig'],
];

const glossaryOf = (lesson: LessonV2): Record<string, Record<string, string>> => {
  const out: Record<string, Record<string, string>> = {};
  for (const g of lesson.glossary ?? []) {
    const gloss: Record<string, string> = {};
    for (const [k, v] of Object.entries(g.gloss)) if (v) gloss[k] = v as string;
    out[normalizeWordToken(g.word)] = gloss;
  }
  return out;
};

describe('tap-to-translate golden fixture (hu)', () => {
  it.each(GOLD.map((r, i) => [i, r[0], r[1], r[2], r[3], r[4], r[5], r[6] ?? ''] as const))('#%i %s: "%s" / %s -> %s', (_i, id, sentence, token, cls, level, lemma, en) => {
    const lesson = getGrammarTopic('hu', id) as LessonV2;
    expect(JSON.stringify(lesson)).toContain(sentence.replace(/ \(innál\)$/, '')); // a real text of that lesson
    const facts = tokenFactsOf(sentence, { learnedLang: 'hu', glossary: glossaryOf(lesson), shared: formGlosses('hu') }).get(normalizeWordToken(token));
    expect(facts).toBeDefined();
    const got: Cls = facts!.name ? 'name' : classifyToken(lessonLevelFor('hu', lesson.level as Level), facts!);
    expect(got).toBe(cls);
    expect(facts!.level).toBe(level);
    if (lemma) expect(huCardOf(token)?.hu).toBe(lemma);
    if (en) expect(resolveGloss(token, { learnedLang: 'hu', nativeLang: 'en', findWord: huCardOf })?.native).toBe(en);
  });

  it('the meaning follows the learner\'s language (en, es, de) and is the same word', () => {
    const native = (l: string) => resolveGloss('otthon', { learnedLang: 'hu', nativeLang: l, findWord: huCardOf })?.native;
    expect([native('en'), native('es'), native('de')]).toEqual(['at home', 'en casa', 'zu Hause']);
  });

  it('an inflected form takes its lemma\'s level and meaning (könyveim -> könyv, A1)', () => {
    const level = (t: string) => tokenFactsOf(t, { learnedLang: 'hu', glossary: {}, shared: formGlosses('hu') }).get(t)?.level;
    expect([level('könyv'), level('könyveim'), level('könyvünk')]).toEqual(['A1', 'A1', 'A1']);
    expect(resolveGloss('könyveim', { learnedLang: 'hu', nativeLang: 'es', findWord: huCardOf })?.native).toBe('el libro');
  });

  it('word fragments (endings, letter names, blanks), place-name forms and e-mail addresses are never words', () => {
    const f = (t: string) => tokenFactsOf(t, { learnedLang: 'hu', glossary: {}, shared: {} }).get(t);
    for (const t of ['ban', 'val/vel', 'dzsé', 'tíz___', 'szegeden', 'budapesti']) expect(f(t)?.level).toBeUndefined();
    expect(huCardOf('ban')).toBeUndefined();
    expect(huCardOf('szegeden')).toBeUndefined();
  });

  it('small function words count as A1 whatever the deck level is (ha is a B2 card)', () => {
    const f = tokenFactsOf('Ha otthon vagy.', { learnedLang: 'hu', glossary: {}, shared: formGlosses('hu') }).get('ha');
    expect(f?.level).toBe('A1');
    expect(huCardOf('ha')?.level).toBe('B2');
  });
});
