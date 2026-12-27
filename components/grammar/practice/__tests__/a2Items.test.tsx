// Every item of the 24 A2 lessons renders in its view and its right answer is accepted; the first item of each view also refuses a
// wrong answer. The items take the three languages in turns: every answer in every language is graded in lib/grammar/__tests__/a2Logic.test.ts.

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(async () => []) }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render, screen } from '@testing-library/react-native';

import { A2ExerciseView } from '@/components/grammar/practice/A2Views';
import type { ViewCtx } from '@/components/grammar/practice/viewKit';
import { A2_TOPICS, type A2Cell, type A2OrderItem, type A2PickItem, type A2TransformItem, type A2TransItem, type A2WhyItem } from '@/lib/grammar/a2Practice';
import { fromEsAccept, practiceFor, roundEntries } from '@/lib/grammar/lessonPractice';
import { setLanguage } from '@/lib/i18n';

type Lang = 'en' | 'hu' | 'de';
const LANGS: Lang[] = ['en', 'hu', 'de'];

function mount(topic: string, lang: Lang, view: string, item: unknown) {
  const practice = practiceFor('es', topic)!;
  const report = jest.fn();
  const ctx: ViewCtx = { practice, contentLang: lang, strict: false, seed: 7, report, next: jest.fn(), mistyped: jest.fn() };
  const out = render(<>{A2ExerciseView({ view: view as never, item, ctx })}</>);
  return { report, out };
}

/** Plays one item right (`ok`) or wrong, returns what the view reported. */
function play(topic: string, lang: Lang, view: string, item: unknown, ok: boolean): boolean | null {
  const { report, out } = mount(topic, lang, view, item);
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  const type = (text: string) => fireEvent.changeText(screen.getByTestId('practice-input'), text);
  if (view === 'pick') {
    const it = item as A2PickItem;
    const cats = practiceFor('es', topic)!.a2!.cats.length;
    const right = 'options' in it && it.options ? 0 : it.cat; // an item with its own options: the first is right
    press(`practice-option-${ok ? right : (right + 1) % cats}`);
  } else if (view === 'match') {
    press(`practice-option-${ok ? 0 : 1}`);
  } else if (view === 'why') {
    const it = item as A2WhyItem;
    press(`practice-option-${ok ? it.correct : (it.correct + 1) % it.options.length}`);
  } else if (view === 'order') {
    const it = item as A2OrderItem;
    const n = it.accept[0].length;
    if (ok) for (let i = 0; i < n; i++) press(`practice-tile-${i}`);
    else press(`practice-tile-${n}`);
    press('practice-check');
  } else if (view === 'trans') {
    const it = item as A2TransItem;
    type(ok ? (it.dir === 'toEs' ? it.accept[0] : fromEsAccept(it as never, lang)[0]) : 'zzz');
    press('practice-check');
  } else if (view === 'transform') {
    const it = item as A2TransformItem;
    type(ok ? it.accept[0] : it.sentence);
    press('practice-check');
  } else {
    const it = item as A2Cell;
    type(ok ? it.accept[0] : 'zzz');
    press('practice-check');
  }
  const first = report.mock.calls[0];
  out.unmount();
  // the call logs of the mocks keep every closed screen in memory: without this the file runs out of memory on CI
  jest.clearAllMocks();
  return first ? (first[0] as boolean) : null;
}

describe.each(A2_TOPICS)('A2 lesson %s', (topic) => {
  const practice = practiceFor('es', topic)!;
  const entries = [...practice.a2!.tables.flatMap((tb) => [...roundEntries(practice, tb.id as never).values()]), ...[...roundEntries(practice, 'test').values()]];
  it('every item renders and its right answer is accepted, a wrong one is not', () => {
    const refusedOnce = new Set<string>();
    entries.forEach((e, n) => {
      const lang = LANGS[n % LANGS.length];
      setLanguage(lang);
      const id = (e.item as { id: string }).id;
      expect({ id, lang, ok: play(topic, lang, e.view, e.item, true) }).toEqual({ id, lang, ok: true });
      if (refusedOnce.has(e.view)) return;
      refusedOnce.add(e.view);
      expect({ id, lang, ok: play(topic, lang, e.view, e.item, false) }).toEqual({ id, lang, ok: false });
    });
    setLanguage('en');
  });
});
