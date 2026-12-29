// An open tab keeps its OLD web bundle across a deploy but reads the NEW content packs. The bundles up to 4.3.6 crash on a rewrite
// task whose `tense` names a form they do not know (the lesson test and the drill read the name's text), so the published packs
// carry those tasks in `itemsNew`, as [index, item] pairs, which an old bundle ignores; the new one puts them back in their
// places (withLateItems in lib/games/content/webPacks.ts).

/** The names of the forms that the web bundle of 4.3.6 knows. A form added later stays out of this list. */
export const OLD_TENSES = [
  'presente',
  'indefinido',
  'imperfecto',
  'perfecto',
  'futuro-simple',
  'ir-a',
  'condicional',
  'subjuntivo-presente',
  'imperativo-negativo',
  'pluscuamperfecto',
  'subjuntivo-perfecto',
  'futuro-condicional-perfecto',
  'en-statement',
  'en-negative',
  'en-question',
  'en-i-you-we-they',
  'en-he-she-it',
];

const known = new Set(OLD_TENSES);
const isLate = (item) => !!item?.tense && !(known.has(item.tense.from) && known.has(item.tense.to));

/** The lesson as it is published: the same object if every task is safe for an old bundle. */
export function splitLateItems(lesson) {
  if (!Array.isArray(lesson.items) || !lesson.items.some(isLate)) return lesson;
  const itemsNew = lesson.items.flatMap((item, i) => (isLate(item) ? [[i, item]] : []));
  return { ...lesson, items: lesson.items.filter((item) => !isLate(item)), itemsNew };
}
