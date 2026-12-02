// Regression guard (2026-12-02): EVERY lesson of the grammar course (Spanish, English, Hungarian, German) is played in
// GrammarDrill with all its typed kinds (form, transform, write, dictation, opencloze, fix, bank), item by item, with
// the right answer typed the ways a learner types it (exact, Capitalized, decomposed accents, spaces around), under
// both settings of the accent switch. EACH item must be graded right. Until now CI played 11 lessons this way, and
// Kálmán found a right answer ("llegué") rejected on a screen CI only sampled. A red case here is a right answer the
// app rejects.
// This file is append-only (CI): add new variants or cases as new lines at the end.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useLocalSearchParams: () => ({}),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import { getDb } from '@/lib/database.web';
import { buildGrammarRound, grammarRoundItemKind } from '@/lib/games/grammarChoice';
import { setLanguage } from '@/lib/i18n';
import { SYLLABUS_LEVELS, hasLesson, lessonFor, syllabusForLevel } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(300_000);
const flush = makeFlush(3);

type Item = Record<string, any>;
const KINDS = ['form', 'transform', 'write', 'dictation', 'opencloze', 'fix', 'bank'] as const;
// [learned language, content language]
const LANGS: [string, string][] = [['es', 'en'], ['en', 'es'], ['hu', 'en'], ['de', 'en']];

function lessonsWithTypedItems(lang: string): string[] {
  const ids = [...new Set(SYLLABUS_LEVELS.flatMap((l) => syllabusForLevel(l, lang)).map((x) => x.id))].filter((id) => hasLesson(lang, id));
  return ids.filter((id) => buildGrammarRound(lessonFor(lang, id)!, 1).some((r) => (KINDS as readonly string[]).includes(grammarRoundItemKind(r))));
}

const CASES = LANGS.flatMap(([lang, content]) => lessonsWithTypedItems(lang).map((id) => [`${lang} ${id}`, lang, id, content] as const));

const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
// the right answer as a learner can type it; `n` picks the variant, so consecutive items get different ones
function variant(answer: string, n: number): string {
  const all = [answer, upperFirst(answer), answer.normalize('NFD'), `  ${answer}  `];
  return all[n % all.length];
}

function typeAndCheck(kind: string, item: Item, n: number): string {
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
  switch (kind) {
    case 'form': {
      const v = variant(item.answer, n);
      type('formInput', v);
      press('formCheck');
      press('grammar-next');
      return v;
    }
    case 'transform': {
      const v = variant(item.answer, n);
      type('transform-input', v);
      press('transform-check');
      press('transform-next');
      return v;
    }
    case 'write':
    case 'dictation': {
      const v = variant(item.es, n);
      type(`${kind}-input`, v);
      press(`${kind}-check`);
      press('grammar-next');
      return v;
    }
    case 'fix': {
      const v = variant(item.answer, n);
      press(`fix-word-${item.wrongIndex}`);
      type('fix-input', v);
      press('fix-check');
      press('grammar-next');
      return v;
    }
    case 'bank': {
      const v = variant(item.answer, n);
      type('bank-input', v);
      press('bank-check');
      press('grammar-next');
      return v;
    }
    case 'opencloze': {
      const vs = (item.answers as string[]).map((a, i) => variant(a, n + i));
      vs.forEach((v, i) => type(`cloze-input-${i}`, v));
      press('cloze-check');
      press('grammar-next');
      return vs.join(' | ');
    }
    default:
      throw new Error(`no player for kind ${kind}`);
  }
}

describe('GrammarDrill: every lesson of the course, every typed item graded right (frozen)', () => {
  it('plays the lessons of the grammar course (299 lessons on 2026-12-02)', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(299);
  });

  describe.each([false, true])('strict accents %s', (strict) => {
    it.each(CASES)('%s: every typed item is graded right', async (_name, lang, id, content) => {
      jest.clearAllMocks();
      setLanguage('en');
      await getDb().setStrictAccents(strict);
      const lesson = lessonFor(lang, id)!;
      const kindOf = new Map(buildGrammarRound(lesson, 1).map((r) => [String((r.item as Item).id), grammarRoundItemKind(r) as string]));
      const byId = new Map((lesson.items as Item[]).map((i) => [String(i.id), i]));
      const expected = [...kindOf.values()].filter((k) => (KINDS as readonly string[]).includes(k)).length;
      const onFinish = jest.fn();
      const answered: { id: string; correct: boolean }[] = [];
      let current = '';
      const view = render(
        <GrammarDrill
          topic={lesson}
          learnedLang={lang}
          contentLang={content}
          kinds={[...KINDS] as never}
          onFinish={onFinish}
          onItemChange={(itemId) => (current = itemId)}
          onAnswer={(itemId, correct) => answered.push({ id: itemId, correct })}
        />
      );
      await flush(3);
      const typedBy: Record<string, string> = {};
      for (let n = 0; n < 2 * expected + 5 && onFinish.mock.calls.length === 0; n++) {
        const item = byId.get(current);
        if (!item) throw new Error(`no item on screen (current=<${current}>)`);
        typedBy[item.id] = typeAndCheck(kindOf.get(String(item.id))!, item, n + (strict ? 1 : 0));
      }
      view.unmount();
      const rejected = answered.filter((a) => !a.correct).map((a) => `${a.id} (${kindOf.get(a.id)}) typed=<${typedBy[a.id]}>`);
      expect(rejected).toEqual([]);
      expect({ answers: answered.length, distinct: new Set(answered.map((a) => a.id)).size }).toEqual({ answers: expected, distinct: expected });
      expect(onFinish).toHaveBeenCalledTimes(1);
    });
  });
});
