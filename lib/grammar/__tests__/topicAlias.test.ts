import { doneGrammarTopicProgress } from '../syllabus';
import { lessonScoresByTopic } from '../lessonScore';
import { withTopicAliases } from '../topicAlias';

describe('merged grammar topic ids keep their progress', () => {
  it('re-keys the rows of the two merged-away lessons to indefinido-irregular', () => {
    const rows = [{ itemId: 'indefinido-10-verbos:form', state: 'done' }, { itemId: 'indefinido-cambios-raiz', state: 'done' }, { itemId: 'imperfecto:form', state: 'done' }];
    expect(withTopicAliases(rows).map((r) => r.itemId)).toEqual(['indefinido-irregular:form', 'indefinido-irregular', 'indefinido-10-verbos:form', 'indefinido-cambios-raiz', 'imperfecto:form']);
  });

  it('a learner who finished the old lesson (old single-row progress) sees indefinido-irregular done', () => {
    for (const old of ['indefinido-cambios-raiz', 'indefinido-10-verbos']) {
      const done = doneGrammarTopicProgress('es', [{ itemId: old, state: 'done', data: { correct: 9, total: 10 } }]);
      expect(done.get('indefinido-irregular')).toEqual({ state: 'done', correct: 9, total: 10 });
    }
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
