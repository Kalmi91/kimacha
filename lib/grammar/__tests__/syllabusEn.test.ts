// The English syllabus (es→en direction) is generated from the English
// topic tree, while the Spanish syllabus stays byte-for-byte unchanged.

import { createHash } from 'crypto';
import {
  getGrammarSyllabus,
  getGrammarUnits,
  SYLLABUS_LEVELS,
  hasLesson,
  lessonCoverage,
  nextWrittenTopic,
  orphanLessons,
  syllabusForLevel,
  syllabusLevels,
  syllabusTopic,
  topicsForUnit,
  unitsForLevel,
} from '../syllabus';

const GRAMMAR_SYLLABUS = getGrammarSyllabus();
const GRAMMAR_UNITS = getGrammarUnits();

// The B1 and B2 lessons written so far, in syllabus order (B2 grows lesson by lesson).
const C1_WRITTEN: string[] = ['negative_inversion', 'cleft_sentences', 'conditional_inversion', 'subjunctive_hypothetical', 'verb_patterns_advanced', 'participle_clauses', 'reduced_relative', 'nominalization', 'hedging_language', 'discourse_markers', 'ellipsis_substitution', 'phrasal_verbs_c1'];
const B2_WRITTEN: string[] = ['past_perfect_continuous', 'future_continuous_perfect', 'ability_past', 'third_conditional', 'wish_if_only', 'conditional_connectors', 'passive_advanced', 'causative_have', 'reporting_verbs', 'non_defining_relative', 'quantifiers', 'comparison_advanced', 'linking_contrast', 'purpose_result', 'phrasal_verbs'];
const B1_WRITTEN: string[] = ['present_perfect_vs_past', 'present_perfect_continuous', 'past_continuous', 'past_perfect', 'used_to', 'will_vs_going_to', 'first_conditional', 'second_conditional', 'modals_obligation_advice', 'modals_deduction', 'passive_voice', 'defining_relative_clauses', 'reported_speech', 'gerund_vs_infinitive', 'question_tags', 'reflexive_pronouns', 'indirect_questions', 'so_such', 'zero_conditional', 'adjective_order', 'so_do_i', 'too_enough', 'was_going_to', 'adjective_verb_prepositions', 'the_or_no_article'];

describe('English grammar syllabus (lang = en)', () => {
  it('has the 83 grammar topics of the English topic tree, levels A1, A2, B1, B2 and C1', () => {
    expect(syllabusLevels('en')).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
    expect(syllabusForLevel('A1', 'en')).toHaveLength(18);
    expect(syllabusForLevel('A2', 'en')).toHaveLength(13);
    expect(syllabusForLevel('B1', 'en')).toHaveLength(25);
    expect(syllabusForLevel('B2', 'en')).toHaveLength(15);
    expect(syllabusForLevel('C1', 'en')).toHaveLength(12);
    expect(lessonCoverage('en').planned).toBe(83);
  });

  it('opens A1 with basic_verbs, then the A1 topics in tree order', () => {
    const a1 = syllabusForLevel('A1', 'en').map((t) => t.id);
    expect(a1[0]).toBe('basic_verbs');
    expect(a1[1]).toBe('to_be');
    expect(syllabusTopic('basic_verbs', 'en')?.unit).toBe('A1.1');
  });

  it('groups topics into the sublevel units, each with a title in both languages', () => {
    expect(unitsForLevel('A1', 'en').map((u) => u.id)).toEqual(['A1.1', 'A1.2', 'A1.3', 'A1.4', 'A1.5', 'A1.6']);
    expect(unitsForLevel('A2', 'en').map((u) => u.id)).toEqual(['A2.1', 'A2.2', 'A2.3', 'A2.4', 'A2.5']);
    // B1.1-B1.4 are vocabulary sublevels, only the grammar ones are units.
    expect(unitsForLevel('B1', 'en').map((u) => u.id)).toEqual(['B1.5', 'B1.6', 'B1.7', 'B1.8']);
    expect(unitsForLevel('B2', 'en').map((u) => u.id)).toEqual(['B2.1', 'B2.2', 'B2.3', 'B2.4']);
    expect(unitsForLevel('C1', 'en').map((u) => u.id)).toEqual(['C1.1', 'C1.2', 'C1.3', 'C1.4']);
    for (const lvl of syllabusLevels('en')) {
      for (const unit of unitsForLevel(lvl, 'en')) {
        expect(topicsForUnit(unit.id, 'en').length).toBeGreaterThan(0);
        for (const l of ['en', 'es']) expect(unit.title[l]).toBeTruthy();
      }
      for (const topic of syllabusForLevel(lvl, 'en')) {
        for (const l of ['en', 'es']) expect(topic.title[l]).toBeTruthy();
      }
    }
  });

  it('has only the lessons written so far, and nothing is orphaned', () => {
    expect(lessonCoverage('en').written).toBe(31 + B1_WRITTEN.length + B2_WRITTEN.length + C1_WRITTEN.length);
    expect(hasLesson('en', 'to_be')).toBe(true);
    expect(hasLesson('en', 'articles')).toBe(true);
    expect(hasLesson('en', 'present_simple')).toBe(true);
    expect(hasLesson('en', 'plurals')).toBe(true);
    expect(hasLesson('en', 'this_that')).toBe(true);
    expect(hasLesson('en', 'possessives')).toBe(true);
    expect(hasLesson('en', 'there_is_are')).toBe(true);
    expect(hasLesson('en', 'prepositions')).toBe(true);
    expect(hasLesson('en', 'have_got')).toBe(true);
    expect(hasLesson('en', 'can_ability')).toBe(true);
    expect(hasLesson('en', 'question_words')).toBe(true);
    expect(hasLesson('en', 'present_continuous')).toBe(true);
    expect(hasLesson('en', 'past_simple_regular')).toBe(true);
    expect(hasLesson('en', 'past_simple_irregular')).toBe(true);
    expect(hasLesson('en', 'going_to')).toBe(true);
    expect(hasLesson('en', 'will')).toBe(true);
    expect(hasLesson('en', 'present_perfect')).toBe(true);
    expect(hasLesson('en', 'comparatives')).toBe(true);
    expect(hasLesson('en', 'superlatives')).toBe(true);
    expect(hasLesson('en', 'must_have_to')).toBe(true);
    expect(hasLesson('en', 'basic_verbs')).toBe(true);
    expect(nextWrittenTopic('en', 'basic_verbs')?.id).toBe('to_be');
    expect(nextWrittenTopic('en', 'to_be')?.id).toBe('articles');
    expect(nextWrittenTopic('en', 'articles')?.id).toBe('present_simple');
    expect(nextWrittenTopic('en', 'present_simple')?.id).toBe('plurals');
    expect(nextWrittenTopic('en', 'plurals')?.id).toBe('this_that');
    expect(nextWrittenTopic('en', 'this_that')?.id).toBe('possessives');
    expect(nextWrittenTopic('en', 'possessives')?.id).toBe('there_is_are');
    expect(nextWrittenTopic('en', 'there_is_are')?.id).toBe('prepositions');
    expect(nextWrittenTopic('en', 'prepositions')?.id).toBe('have_got');
    expect(nextWrittenTopic('en', 'have_got')?.id).toBe('can_ability');
    expect(nextWrittenTopic('en', 'can_ability')?.id).toBe('question_words');
    expect(nextWrittenTopic('en', 'question_words')?.id).toBe('present_continuous');
    expect(nextWrittenTopic('en', 'present_continuous')?.id).toBe('object_pronouns');
    const a1New = ['object_pronouns', 'imperatives', 'some_any', 'would_like', 'possessive_pronouns', 'past_simple_regular'];
    a1New.slice(0, -1).forEach((id, i) => expect(nextWrittenTopic('en', id)?.id).toBe(a1New[i + 1]));
    expect(nextWrittenTopic('en', 'past_simple_regular')?.id).toBe('past_simple_irregular');
    expect(nextWrittenTopic('en', 'past_simple_irregular')?.id).toBe('going_to');
    expect(nextWrittenTopic('en', 'going_to')?.id).toBe('will');
    expect(nextWrittenTopic('en', 'will')?.id).toBe('present_perfect');
    expect(nextWrittenTopic('en', 'present_perfect')?.id).toBe('comparatives');
    expect(nextWrittenTopic('en', 'comparatives')?.id).toBe('superlatives');
    expect(nextWrittenTopic('en', 'superlatives')?.id).toBe('must_have_to');
    for (const id of [...B1_WRITTEN, ...B2_WRITTEN, ...C1_WRITTEN]) expect(hasLesson('en', id)).toBe(true);
    const chain = ['must_have_to', 'indefinite_pronouns', 'subject_questions', 'adverbs_manner', 'ed_ing_adjectives', 'make_do', ...B1_WRITTEN, ...B2_WRITTEN, ...C1_WRITTEN];
    chain.forEach((id, i) => expect(nextWrittenTopic('en', id)?.id).toBe(chain[i + 1]));
    expect(orphanLessons('en')).toEqual([]);
  });

  it('does not share topic ids with the Spanish syllabus', () => {
    const es = new Set(GRAMMAR_SYLLABUS.map((t) => t.id));
    for (const lvl of syllabusLevels('en')) {
      for (const t of syllabusForLevel(lvl, 'en')) expect(es.has(t.id)).toBe(false);
    }
  });
});

describe('Spanish grammar syllabus (default lang) is unchanged', () => {
  it('keeps its levels, size and content fingerprint', () => {
    expect(syllabusLevels()).toBe(SYLLABUS_LEVELS);
    expect(syllabusLevels('es')).toBe(SYLLABUS_LEVELS);
    expect(GRAMMAR_SYLLABUS).toHaveLength(SYLLABUS_LEVELS.reduce((n, l) => n + syllabusForLevel(l).length, 0));
    expect(lessonCoverage('es').planned).toBe(GRAMMAR_SYLLABUS.length);
    expect(syllabusTopic('presente-regular')?.level).toBe('A1');
    expect(syllabusTopic('to_be')).toBeUndefined();
    // The Hungarian `hu` and German `de` titles / blurbs are an addition on top (huSyllabus.test.ts, deOverlay.test.ts); the en / es text is what is fingerprinted.
    const withoutHu = JSON.stringify([GRAMMAR_UNITS, GRAMMAR_SYLLABUS], (key, value) => (key === 'hu' || key === 'de' ? undefined : value));
    const fingerprint = createHash('sha1').update(withoutHu).digest('hex');
    expect({ units: GRAMMAR_UNITS.length, topics: GRAMMAR_SYLLABUS.length, fingerprint }).toEqual({
      units: 19,
      topics: 95,
      fingerprint: '52d9be793690cef1ad231e711e38688fff186d72', // ten more B2 and C1 lessons, new unit c1-subjuntivo
    });
  });
});

describe('Hungarian grammar syllabus (lang = hu) keeps its size and content fingerprint', () => {
  it('has 18 units and 90 topics, A1 to C1, and the other syllabi are not touched by it', () => {
    expect(syllabusLevels('hu')).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
    const units = syllabusLevels('hu').flatMap((l) => unitsForLevel(l, 'hu'));
    const topics = syllabusLevels('hu').flatMap((l) => syllabusForLevel(l, 'hu'));
    // The German `de` titles / blurbs are an addition on top (deOverlay.test.ts); the en / es text is what is fingerprinted.
    const fingerprint = createHash('sha1')
      .update(JSON.stringify([units, topics], (key, value) => (key === 'de' ? undefined : value)))
      .digest('hex');
    expect({ units: units.length, topics: topics.length, fingerprint }).toEqual({ units: 18, topics: 90, fingerprint: '96828d07beb2fddc53e98c1b4fca0e1ca4e7b07e' });
    expect(syllabusTopic('lenni-van')).toBeUndefined();
    expect(syllabusTopic('lenni-van', 'en')).toBeUndefined();
    expect(syllabusTopic('lenni-van', 'hu')?.level).toBe('A1');
  });
});
