// What lib/steps.ts may say about an answer: the readable name of a task, and what went wrong. An option of the task goes out as it is,
// because it is the course's own text; of a typed answer only the kind of the mistake, as a '#' code (cloud/steps.ts has their names).
import { syllabusTopic } from './grammar/syllabus';
import type { LessonTestQuestion } from './grammar/lessonTest';
import { levenshtein } from './levenshtein';
import { noteAnswer } from './steps';

const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const noAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');

/** The kind of a mistake in a typed or built answer, against the nearest of the right ones. */
export function typedMistake(given: string | null | undefined, right: readonly string[]): string {
  const typed = plain(given ?? '');
  if (!typed) return '#empty';
  const answers = right.map(plain).filter(Boolean);
  if (answers.some((a) => noAccents(a) === noAccents(typed))) return '#accent';
  const words = typed.split(' ');
  const sorted = [...words].sort().join(' ');
  for (const answer of answers) {
    const wanted = answer.split(' ');
    if (wanted.length > 1 && [...wanted].sort().join(' ') === sorted) return '#order';
  }
  // the same number of words, all but one right: that one word is the mistake
  const nearest = [...answers].sort((a, b) => levenshtein(a, typed) - levenshtein(b, typed))[0];
  if (!nearest) return '#other';
  const wanted = nearest.split(' ');
  const changes = levenshtein(nearest, typed);
  const swapped = changes === 2 && nearest.length > 4 && [...nearest].sort().join('') === [...typed].sort().join(''); // "peror" for "perro"
  if (swapped || changes <= Math.max(1, Math.floor(nearest.length / 8))) return '#typo';
  if (wanted.length > 1) {
    if (words.length === wanted.length - 1 && words.every((w) => wanted.includes(w))) return '#missing';
    if (words.length === wanted.length + 1 && wanted.every((w) => words.includes(w))) return '#extra';
    if (words.length === wanted.length && words.filter((w, i) => w !== wanted[i]).length === 1) return '#word';
  }
  return '#other';
}

/** The task of a grammar lesson. `options`: the choices on the screen, when there were any. */
export function noteTask(
  topicId: string,
  id: string,
  right: boolean,
  about: { lang: string; question?: string; given?: string | null; correct?: string; options?: readonly string[]; lookedUp?: unknown },
): void {
  const { given, options } = about;
  // not every card says what was answered
  const wrong = right || typeof given !== 'string' ? undefined : !options || given === '' ? typedMistake(given, [about.correct ?? '']) : options.includes(given) ? given : undefined;
  const title = syllabusTopic(topicId, about.lang)?.title;
  noteAnswer('grammar', `${topicId}/${id}`, right, {
    text: [title?.hu ?? title?.en ?? topicId, about.question].filter(Boolean).join(': '),
    wrong,
    helped: Boolean(about.lookedUp),
  });
}

/** noteTask for a question of the tests and the random round. */
export function noteQuestion(topicId: string, q: LessonTestQuestion, right: boolean, lang: string, given?: string, lookedUp?: unknown): void {
  const options = q.view.card === 'choice' ? q.view.options : undefined;
  noteTask(topicId, q.id, right, { lang, question: q.review.question, given, correct: q.review.answer, options, lookedUp });
}
