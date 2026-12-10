// The mock exam's word answers for "My mistakes": an answered gap that carries the card id of its word, right or wrong
// (`ok` is the scoring's own decision). Unanswered gaps are not recorded. Pure module.

import type { MockResult } from './score';
import type { MockAnswers, MockExam } from './types';

export function mockWordAnswers(exam: MockExam, result: MockResult, answers: MockAnswers): { itemId: string; knew: boolean }[] {
  const out: { itemId: string; knew: boolean }[] = [];
  for (const paper of exam.papers) {
    for (const task of paper.tasks) {
      if (task.kind !== 'gap_mc' && task.kind !== 'gap_type') continue;
      const scored = result.papers.flatMap((p) => p.tasks).find((r) => r.taskId === task.id);
      const given = answers[task.id] ?? {};
      task.gaps.forEach((g, i) => {
        const value = given[String(i)];
        const answered = task.kind === 'gap_mc' ? typeof value === 'number' : String(value ?? '').trim() !== '';
        const item = scored?.items[i];
        if (g.itemId && answered && item) out.push({ itemId: g.itemId, knew: item.ok });
      });
    }
  }
  return out;
}
