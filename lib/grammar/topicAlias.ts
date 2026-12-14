// Grammar topic ids that were merged into another lesson. The stored game_progress rows keep the old id; they are read
// as rows of the lesson that replaced them, nothing is rewritten in the database.
export const GRAMMAR_TOPIC_ALIAS: Readonly<Record<string, string>> = {
  'indefinido-cambios-raiz': 'indefinido-irregular',
  'indefinido-10-verbos': 'indefinido-irregular',
};

// The exercise kinds each merged-away lesson needed for its done state (its requiredKinds when it still existed).
const REMOVED_REQUIRED_KINDS: Readonly<Record<string, readonly string[]>> = {
  'indefinido-cambios-raiz': ['choice', 'match', 'form', 'transform', 'order'],
  'indefinido-10-verbos': ['choice', 'form', 'why', 'transform', 'order'],
};

/**
 * The merged lesson `target` counts as done through its old lessons only when EVERY lesson merged into it was done: its old
 * single row (itemId === the old id) is done, or all the kinds it required have a done row. Partial progress of one old lesson
 * does not finish the new one (it still shows in the lesson %, see withTopicAliases). Null: not all of them are done.
 */
export function doneViaRemovedLessons(
  target: string,
  rows: readonly { itemId: string; state: string; data: unknown }[],
): { correct: number; total: number } | null {
  const sources = Object.keys(GRAMMAR_TOPIC_ALIAS).filter((old) => GRAMMAR_TOPIC_ALIAS[old] === target);
  if (sources.length === 0) return null;
  let correct = 0;
  let total = 0;
  for (const old of sources) {
    const done = new Map<string, { correct?: number; total?: number }>();
    for (const row of rows) {
      if (row.state !== 'done' || !row.itemId.startsWith(old)) continue;
      if (row.itemId === old) done.set('', (row.data ?? {}) as { correct?: number; total?: number });
      else if (row.itemId.startsWith(old + ':')) done.set(row.itemId.slice(old.length + 1), (row.data ?? {}) as { correct?: number; total?: number });
    }
    const whole = done.get('');
    const parts = whole ? [whole] : (REMOVED_REQUIRED_KINDS[old] ?? []).map((k) => done.get(k));
    if (parts.length === 0 || parts.some((p) => !p)) return null;
    for (const p of parts) {
      correct += p!.correct ?? 0;
      total += p!.total ?? 0;
    }
  }
  return { correct, total };
}

/** The rows of the merged-away lessons re-keyed to the surviving lesson, placed before the original rows (a row of the surviving lesson wins). */
export function withTopicAliases<T extends { itemId: string }>(rows: readonly T[]): T[] {
  const aliased: T[] = [];
  for (const row of rows) {
    const sep = row.itemId.indexOf(':');
    const topic = sep < 0 ? row.itemId : row.itemId.slice(0, sep);
    const target = GRAMMAR_TOPIC_ALIAS[topic];
    if (target) aliased.push({ ...row, itemId: target + (sep < 0 ? '' : row.itemId.slice(sep)) });
  }
  return aliased.length === 0 ? (rows as T[]) : [...aliased, ...rows];
}
