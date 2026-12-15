// The `verbChips` tables that follow each other in a lesson body are ONE card (components/grammar/VerbChipsTable.tsx).
// Pure, so the grouping is testable: `chipRunAt` gives the whole run when entry `k` of `groupTableRuns` starts one.
import type { LessonBlock } from './lessonTypes';
import type { TableBlock } from './tableGroups';

type Entry = { kind: 'block'; block: LessonBlock } | { kind: 'tabs' };

const isChips = (e: Entry | undefined): e is { kind: 'block'; block: TableBlock } =>
  !!e && e.kind === 'block' && e.block.kind === 'table' && !!e.block.verbChips;

/** The consecutive `verbChips` tables starting at entry `k` (empty when `k` is not the first one of a run). */
export function chipRunAt(entries: Entry[], k: number): TableBlock[] {
  if (!isChips(entries[k]) || isChips(entries[k - 1])) return [];
  const run: TableBlock[] = [];
  for (let j = k; isChips(entries[j]); j++) run.push((entries[j] as { block: TableBlock }).block);
  return run;
}

/** Does the entry belong to a chips run but is not its first table (drawn by the run's card)? */
export const isChipFollower = (entries: Entry[], k: number): boolean => isChips(entries[k]) && isChips(entries[k - 1]);
