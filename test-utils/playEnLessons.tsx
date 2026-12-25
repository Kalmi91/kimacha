// The player of the new English lessons on the lesson screen, as a Spanish speaker: every item of every tapped exercise is given
// its right answer, the screen takes it and the round ends with a full score (the typed ones are typed item by item in
// components/__tests__/grammarDrillEveryLesson.frozen.test.tsx); every `accept` variant passes the screen's own check; a wrong
// answer of each exercise stays wrong. The jest.mock lines live in the test file (enNewLessons.play.test.tsx).

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { sentenceBuildMatch } from '@/lib/answerMatch';
import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { isFormAnswerRight, isTransformAnswerRight } from '@/lib/grammar/typedAnswer';
import { gradeCloze, isBankAnswerRight, isFixAnswerRight } from '@/lib/grammar/typedKinds';
import { setLanguage, t } from '@/lib/i18n';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { tileWords } from '@/lib/sentenceCards';
import { makeFlush } from './flush';
import GrammarLessonScreen from '@/app/grammar/[topic]';

const flush = makeFlush(3);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Item = any;

const kindOf = (i: Item): string => i.kind ?? 'choice';
const TAPPED = ['choice', 'why', 'match', 'order'];
async function press(testID: string) {
  fireEvent.press(screen.getByTestId(testID));
  await flush(1);
}
async function type(testID: string, text: string) {
  fireEvent.changeText(screen.getByTestId(testID), text);
  await flush(1);
}
async function pressNode(node: Parameters<typeof fireEvent.press>[0]) {
  fireEvent.press(node);
  await flush(1);
}
const option = (label: string) => screen.getAllByTestId('grammar-option').find((n) => within(n).queryByText(label))!;

/** The word tile of the bank: the last pressable with the word (the placed ones come before the bank, a used slot has no press). */
async function tapTile(word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tiles = screen.getAllByText(new RegExp(`^${escaped}$`, 'i')).filter((n) => {
    for (let p = n.parent; p; p = p.parent) if (p.props.onPress) return true;
    return false;
  });
  await pressNode(tiles[tiles.length - 1]);
}

/** Answers the item on the screen (right or wrong) and goes on. Returns what the screen refused. */
async function answer(item: Item, ok: boolean): Promise<string | null> {
  const s = t();
  let typed = '';
  let taken = true;
  const kind = kindOf(item);
  if (kind === 'choice') {
    typed = item.options[ok ? item.correct : (item.correct + 1) % item.options.length];
    await pressNode(option(typed));
    await press('grammar-next');
  } else if (kind === 'why') {
    typed = item.options[ok ? item.correctIndex : (item.correctIndex + 1) % item.options.length].text.es;
    await pressNode(option(typed));
    await press('grammar-next');
  } else if (kind === 'match') {
    const cells = (side: 'left' | 'right') => screen.getAllByTestId(new RegExp(`^match-${side}-`));
    const cell = (side: 'left' | 'right', text: string) => cells(side).find((n) => within(n).queryByText(text))!;
    if (!ok) {
      await pressNode(cell('left', item.pairs[0].es));
      await pressNode(cell('right', item.pairs[1].en));
    }
    for (const p of item.pairs) {
      await pressNode(cell('left', p.es));
      await pressNode(cell('right', p.en));
    }
    await press('grammar-next');
  } else if (kind === 'order') {
    typed = item.es;
    const words = tileWords(typed);
    for (const w of ok ? words : [...words].reverse()) await tapTile(w);
    await pressNode(screen.getByText(s.card.check));
    taken = screen.queryByText(s.card.wrong) === null;
    await pressNode(screen.getByText(`${s.card.next} →`));
  } else if (kind === 'form') {
    typed = ok ? item.answer : 'zzz';
    await type('formInput', typed);
    await press('formCheck');
    taken = screen.queryByTestId('grammar-mistyped') === null;
    await press('grammar-next');
  } else if (kind === 'transform') {
    typed = ok ? item.answer : 'zzz';
    await type('transform-input', typed);
    await press('transform-check');
    taken = screen.queryByTestId('grammar-mistyped') === null;
    await press('transform-next');
  } else if (kind === 'opencloze') {
    const words: string[] = item.answers.map((a: string, i: number) => (ok ? a : 'zzz'));
    typed = words.join(' / ');
    for (const [i, w] of words.entries()) await type(`cloze-input-${i}`, w);
    await press('cloze-check');
    taken = screen.queryByTestId('cloze-correct') !== null;
    await press('grammar-next');
  } else if (kind === 'fix' || kind === 'bank') {
    if (kind === 'fix') await press(`fix-word-${item.wrongIndex}`);
    typed = ok ? item.answer : 'zzz';
    await type(`${kind}-input`, typed);
    await press(`${kind}-check`);
    taken = screen.queryByTestId(`${kind}-correct`) !== null;
    await press('grammar-next');
  } else throw new Error(`no player for the kind ${kind}`);
  return taken ? null : `${item.id}: "${typed}"`;
}

async function openRound(kind: string) {
  const db = getDb();
  await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
  await db.resetGameProgress(RESUME_GAME_ID);
  const view = render(<GrammarLessonScreen />);
  await flush(4);
  await press(`grammar-start-${kind}`);
  await flush(2);
  return view;
}
const onScreen = (items: Item[]): Item => {
  const id = String(screen.getByTestId('fb-card').props.children).split(':').pop();
  return items.find((i) => i.id === id);
};

/** The checks for each of the topics, and a wrong answer of each exercise in the first lesson that has it; `setTopic` sets the topic of the mocked route. */
export function playEnLessons(topics: string[], setTopic: (topic: string) => void) {
  const refusedKinds = new Set<string>();
  describe.each(topics)('the new English lesson %s', (topic) => {
    beforeEach(async () => {
      setTopic(topic);
      const db = getDb();
      await db.setOnboarding('es', 'en');
      (db as unknown as { __setLevelForTest: (l: string) => void }).__setLevelForTest('A1');
      await db.setStrictAccents(false);
      setLanguage('es');
    });

    const items = () => lessonFor('en', topic)!.items as Item[];
    const kinds = () => [...new Set(items().map(kindOf))];

    it('takes the right answer of every tapped item, to the end of each round', async () => {
      const refused: string[] = [];
      for (const kind of kinds().filter((k) => TAPPED.includes(k))) {
        const own = items().filter((i) => kindOf(i) === kind);
        const units = own.reduce((n, i) => n + (kind === 'match' ? i.pairs.length : 1), 0);
        const view = await openRound(kind);
        const seen = new Set<string>();
        const before = refused.length;
        for (let n = 0; n < own.length; n++) {
          const item = onScreen(own);
          seen.add(item.id);
          const bad = await answer(item, true);
          if (bad) refused.push(bad);
        }
        expect(seen.size).toBe(own.length);
        if (refused.length === before) expect(screen.getByTestId('grammar-score')).toHaveTextContent(`${units}/${units}`);
        view.unmount();
        await flush();
      }
      expect(refused).toEqual([]);
    }, 60_000);

    // the screen run above types `answer`; the variants go through the same check functions the screen calls
    it('takes every accepted variant', () => {
      const lesson = lessonFor('en', topic)!;
      const subject = { learnedLang: 'en', body: (lesson as Item).body, topic };
      const refused: string[] = [];
      for (const item of items()) {
        const kind = kindOf(item);
        const check = (typed: string, ok: boolean) => ok || refused.push(`${item.id}: "${typed}"`);
        if (kind === 'opencloze') {
          (item.accept ?? []).forEach((more: string[], gap: number) =>
            more.forEach((word) => {
              const typed = item.answers.map((a: string, i: number) => (i === gap ? word : a));
              check(word, gradeCloze(item, typed, false, subject).every(Boolean));
            })
          );
          continue;
        }
        for (const typed of item.accept ?? []) {
          if (kind === 'form') check(typed, isFormAnswerRight(typed, item, 'en', false));
          else if (kind === 'transform') check(typed, isTransformAnswerRight(typed, item, false));
          else if (kind === 'fix') check(typed, isFixAnswerRight(typed, item, false, subject));
          else if (kind === 'bank') check(typed, isBankAnswerRight(typed, item, false, subject));
          else if (kind === 'order') {
            // the tiles of the screen are the words of `es`, so a variant has to be an order of those words
            const sorted = (s: string) => tileWords(s).map((w) => w.toLowerCase()).sort();
            check(typed, sorted(typed).join(' ') === sorted(item.es).join(' ') && sentenceBuildMatch(tileWords(typed), tileWords(typed)));
          } else refused.push(`${item.id}: no check for the accept of the kind ${kind}`);
        }
      }
      expect(refused).toEqual([]);
    });

    const newKinds = [...new Set((lessonFor('en', topic)!.items as Item[]).map(kindOf))].filter((k) => !refusedKinds.has(k));
    newKinds.forEach((k) => refusedKinds.add(k));
    if (newKinds.length > 0) it(`keeps a wrong answer wrong: ${newKinds.join(', ')}`, async () => {
      for (const kind of newKinds) {
        const own = items().filter((i) => kindOf(i) === kind);
        const view = await openRound(kind);
        const item = onScreen(own);
        await answer(item, false);
        const run = (await getDb().getGameProgress(GRAMMAR_PROGRESS_KEY)).find((r) => r.itemId === `${topic}:${kind}:run`);
        expect([item.id, (run?.data as { correct: number } | undefined)?.correct]).toEqual([item.id, kind === 'match' ? item.pairs.length - 1 : 0]);
        view.unmount();
        await flush();
      }
    }, 60_000);
  });
}
