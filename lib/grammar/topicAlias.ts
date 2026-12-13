// Grammar topic ids that were merged into another lesson. The stored game_progress rows keep the old id; they are read
// as rows of the lesson that replaced them, nothing is rewritten in the database.
export const GRAMMAR_TOPIC_ALIAS: Readonly<Record<string, string>> = {
  'indefinido-cambios-raiz': 'indefinido-irregular',
  'indefinido-10-verbos': 'indefinido-irregular',
};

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
