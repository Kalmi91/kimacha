import { doneGrammarTopicProgress } from '../syllabus';
import { lessonScoresByTopic } from '../lessonScore';
import { GRAMMAR_TOPIC_ALIAS, withTopicAliases } from '../topicAlias';
import { evidenceFromRows } from '../randomRound';

describe('merged grammar topic ids keep their progress', () => {
  it('re-keys the rows of the two merged-away lessons to indefinido-irregular', () => {
    const rows = [{ itemId: 'indefinido-10-verbos:form', state: 'done' }, { itemId: 'indefinido-cambios-raiz', state: 'done' }, { itemId: 'imperfecto:form', state: 'done' }];
    expect(withTopicAliases(rows).map((r) => r.itemId)).toEqual(['indefinido-irregular:form', 'indefinido-irregular', 'indefinido-10-verbos:form', 'indefinido-cambios-raiz', 'imperfecto:form']);
  });

  const done = (itemId: string, correct = 9, total = 10) => ({ itemId, state: 'done', data: { correct, total } });
  const KINDS: Record<string, string[]> = {
    'indefinido-cambios-raiz': ['choice', 'match', 'form', 'transform', 'order'],
    'indefinido-10-verbos': ['choice', 'form', 'why', 'transform', 'order'],
  };

  it('finishing only ONE of the two removed lessons does not finish indefinido-irregular', () => {
    for (const old of Object.keys(KINDS)) {
      expect(doneGrammarTopicProgress('es', [done(old)]).has('indefinido-irregular')).toBe(false);
      expect(doneGrammarTopicProgress('es', KINDS[old].map((k) => done(`${old}:${k}`))).has('indefinido-irregular')).toBe(false);
    }
  });

  it('both removed lessons done (old single rows, or every kind of each) = indefinido-irregular done', () => {
    const single = doneGrammarTopicProgress('es', [done('indefinido-cambios-raiz'), done('indefinido-10-verbos', 7, 10)]);
    expect(single.get('indefinido-irregular')).toEqual({ state: 'done', correct: 16, total: 20 });
    const kinds = Object.entries(KINDS).flatMap(([old, ks]) => ks.map((k) => done(`${old}:${k}`, 1, 1)));
    expect(doneGrammarTopicProgress('es', kinds).get('indefinido-irregular')).toEqual({ state: 'done', correct: 10, total: 10 });
    // one lesson as a single row, the other per kind
    const mixed = [done('indefinido-cambios-raiz'), ...KINDS['indefinido-10-verbos'].map((k) => done(`indefinido-10-verbos:${k}`, 1, 1))];
    expect(doneGrammarTopicProgress('es', mixed).has('indefinido-irregular')).toBe(true);
  });

  it('the merged lesson itself done (its own single row) is done, whatever the old lessons say; the old ids are not topics', () => {
    const result = doneGrammarTopicProgress('es', [done('indefinido-irregular'), done('indefinido-10-verbos')]);
    expect(result.get('indefinido-irregular')).toEqual({ state: 'done', correct: 9, total: 10 });
    expect([...result.keys()].some((k) => k in GRAMMAR_TOPIC_ALIAS)).toBe(false);
  });

  it('partial progress of one old lesson still shows in the lesson %', () => {
    const rows = [{ itemId: 'indefinido-10-verbos:form:best', state: 'best', data: { correct: 8, total: 10 } }];
    expect(lessonScoresByTopic(rows as never, (id) => (id === 'indefinido-irregular' ? (['form'] as never) : [])).has('indefinido-irregular')).toBe(true);
  });

  it('the random-round evidence of an old lesson is read as the merged lesson\'s, its own evidence wins', () => {
    const ev = (n: number) => ({ answers: Array.from({ length: n }, (_, i) => ({ id: `q${i}`, kind: 'form', ok: true, at: '2026-01-01' })) });
    const old = evidenceFromRows([{ itemId: 'indefinido-10-verbos', state: 'evidence', data: ev(1) }] as never);
    expect(old.has('indefinido-irregular')).toBe(true);
    const both = evidenceFromRows([
      { itemId: 'indefinido-10-verbos', state: 'evidence', data: ev(1) },
      { itemId: 'indefinido-irregular', state: 'evidence', data: ev(2) },
    ] as never);
    expect(both.get('indefinido-irregular')?.answers).toHaveLength(2);
  });

  it('the lesson % of the old lesson counts for indefinido-irregular', () => {
    const rows = [
      { itemId: 'indefinido-cambios-raiz:form:best', state: 'best', data: { correct: 8, total: 10 } },
      { itemId: 'indefinido-cambios-raiz:answered', state: 'x', data: 10 },
    ];
    const scores = lessonScoresByTopic(rows as never, (id) => (id === 'indefinido-irregular' ? (['form'] as never) : []));
    expect(scores.has('indefinido-irregular')).toBe(true);
  });
});
