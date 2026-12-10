// Feedback rows 820-821 (v4.2.24, A0 en→es, presente-irregular deck): "a task where these words have to be put together".
// The approved plan (JAVASLAT-820-821, Kálmán 2026-12-09 "Igen, mind": 1a 2b 3a 4a): 12 question → answer items in the
// existing word order kind ("Szórend") of the presente-irregular lesson, 6 table verbs x 2 (tú question → yo answer,
// ustedes question → nosotros answer). The question stays Spanish (no translation), the sibling verb form is always one of
// the unneeded tiles (so the learner has to understand who is asked), nothing is read aloud, and the items are trial items
// reached from the lesson's own word order button.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { OrderDrillItem } from '@/components/grammar/NewKinds';
import { ThemeProvider } from '@/lib/ThemeContext';
import { getGrammarTopics, grammarKindCounts, isOrderItem, type GrammarItem, type GrammarTopicData } from '@/lib/games/content';
import { withOverlay } from '@/lib/grammar/overlay';
import { tileWords } from '@/lib/sentenceCards';
import { speak } from '@/lib/speech';
import huSidecar from '@/data/games/grammar-hu/es/presente-irregular.json';
import deSidecar from '@/data/games/grammar-de/es/presente-irregular.json';
import { buildLessonTest } from '../lessonTest';
import { orderDistractorCount, orderDistractors } from '../orderTiles';
import { lessonFor } from '../syllabus';
import { askedTableCellsForLesson } from '../tableDeck';
import type { OrderItem } from '../lessonTypes';

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));

const wrap = (node: React.ReactElement) => render(<ThemeProvider>{node}</ThemeProvider>);

// yo, nosotros, tú, ustedes
const VERBS: Record<string, [string, string, string, string]> = {
  tener: ['tengo', 'tenemos', 'tienes', 'tienen'],
  venir: ['vengo', 'venimos', 'vienes', 'vienen'],
  decir: ['digo', 'decimos', 'dices', 'dicen'],
  hacer: ['hago', 'hacemos', 'haces', 'hacen'],
  poner: ['pongo', 'ponemos', 'pones', 'ponen'],
  salir: ['salgo', 'salimos', 'sales', 'salen'],
};

const lesson = lessonFor('es', 'presente-irregular') as GrammarTopicData;
const orders = (lesson.items as GrammarItem[]).filter(isOrderItem) as OrderItem[];
// a question → answer item: its prompt is a Spanish question
const asked = orders.filter((it) => it.prompt.en.startsWith('¿'));
const words = (s: string) => tileWords(s).map((w) => w.toLowerCase());

describe('a fixed unneeded tile (orderDistractors)', () => {
  const item: OrderItem = { kind: 'order', id: 'trap-test', prompt: { en: '¿Tienes hermanos?', es: '¿Tienes hermanos?' }, es: 'Sí, tengo dos hermanas.', traps: ['tenemos'] };
  const others = [item, { id: 'o1', es: 'No, tenemos un gato.' }, { id: 'o2', es: 'Mi padre tiene un carro nuevo.' }, { id: 'o3', es: 'Ana dice la verdad.' }];

  it('is always among the unneeded tiles, and the count stays 2 or 3', () => {
    const d = orderDistractors(item, others);
    expect(d).toContain('tenemos');
    expect(d).toHaveLength(orderDistractorCount(item.id));
    expect(new Set(d).size).toBe(d.length);
  });

  it('does not depend on the order of the lesson items', () => {
    expect(orderDistractors(item, others)).toEqual(orderDistractors(item, [...others].reverse()));
  });

  it('an item without a fixed tile gets the same tiles as before', () => {
    const plain = { id: item.id, es: item.es };
    expect(orderDistractors({ ...plain, traps: [] }, others)).toEqual(orderDistractors(plain, others));
  });
});

describe('presente-irregular: question → answer word order (rows 820-821)', () => {
  it('has 12 question → answer items, all trial', () => {
    expect(asked).toHaveLength(12);
    for (const it of asked) expect({ id: it.id, trial: it.trial }).toEqual({ id: it.id, trial: true });
  });

  it('every table verb has a tú → yo and an ustedes → nosotros item, the sibling form is its fixed unneeded tile', () => {
    for (const [verb, [yo, nos, tu, ustedes]] of Object.entries(VERBS)) {
      const toYo = asked.filter((it) => words(it.es).includes(yo) && words(it.prompt.es).includes(tu));
      const toNos = asked.filter((it) => words(it.es).includes(nos) && words(it.prompt.es).includes(ustedes) && words(it.prompt.es).includes('ustedes'));
      expect({ verb, toYo: toYo.length, toNos: toNos.length }).toEqual({ verb, toYo: 1, toNos: 1 });
      expect({ verb, traps: toYo[0].traps }).toEqual({ verb, traps: [nos] });
      expect({ verb, traps: toNos[0].traps }).toEqual({ verb, traps: [yo] });
      expect({ verb, inTiles: orderDistractors(toYo[0], lesson.items).includes(nos) }).toEqual({ verb, inTiles: true });
      expect({ verb, inTiles: orderDistractors(toNos[0], lesson.items).includes(yo) }).toEqual({ verb, inTiles: true });
    }
  });

  it('every table verb is said at least 4 times (question and answer, two persons)', () => {
    for (const [verb, forms] of Object.entries(VERBS)) {
      const n = asked.flatMap((it) => [...words(it.prompt.es), ...words(it.es)]).filter((w) => forms.includes(w)).length;
      expect({ verb, atLeast4: n >= 4 }).toEqual({ verb, atLeast4: true });
    }
  });

  it('the question is not translated: the same Spanish text in every interface language', () => {
    const hu = withOverlay(lesson, 'hu', huSidecar as Record<string, string>);
    const de = withOverlay(lesson, 'de', deSidecar as Record<string, string>);
    const promptOf = (l: GrammarTopicData, id: string) => ((l.items as GrammarItem[]).find((i) => i.id === id) as OrderItem).prompt;
    for (const it of asked) {
      expect({ id: it.id, es: it.prompt.es }).toEqual({ id: it.id, es: it.prompt.en });
      expect({ id: it.id, hu: promptOf(hu, it.id).hu }).toEqual({ id: it.id, hu: it.prompt.en });
      expect({ id: it.id, de: promptOf(de, it.id).de }).toEqual({ id: it.id, de: it.prompt.en });
    }
  });

  it('they stay out of the lesson test, and the word order button counts them', () => {
    const test = buildLessonTest(lesson, { seed: 1, learnedLang: 'es', contentLang: 'en', size: 9999 });
    const ids = new Set(test.map((q) => q.id));
    for (const it of asked) expect({ id: it.id, inTest: ids.has(it.id) }).toEqual({ id: it.id, inTest: false });
    expect(grammarKindCounts(lesson).order).toBe(orders.length);
    expect(orders.length).toBe(17);
  });
});

describe('the table deck stays as it was', () => {
  const cells = (l: GrammarTopicData, lang: string) => askedTableCellsForLesson(l, lang).map((c) => `${c.verb}:${c.person}:${c.answer}`);

  it('an order item never adds a cell to a deck (its accept orders are tiles, not typed answers)', () => {
    for (const lang of ['es', 'en', 'hu', 'de']) {
      for (const l of getGrammarTopics(lang)) {
        const without = { ...l, items: (l.items as GrammarItem[]).filter((i) => !isOrderItem(i)) } as unknown as GrammarTopicData;
        expect({ where: `${lang}/${l.topic}`, cells: cells(l, lang) }).toEqual({ where: `${lang}/${l.topic}`, cells: cells(without, lang) });
      }
    }
  });

  it('the new items and the "poner" gloss (it lets the word gate know ponemos) leave the presente-irregular deck alone', () => {
    const ids = new Set(asked.map((it) => it.id));
    const before = {
      ...lesson,
      items: (lesson.items as GrammarItem[]).filter((i) => !ids.has(i.id)),
      glossary: (lesson.glossary ?? []).filter((g) => g.word !== 'poner'),
    } as unknown as GrammarTopicData;
    expect(cells(lesson, 'es')).toEqual(cells(before, 'es'));
  });
});

describe('the drill (OrderDrillItem)', () => {
  const item = asked.find((it) => words(it.es).includes('tengo'))!;

  const play = (build: string[]) => {
    (speak as jest.Mock).mockClear();
    const onDone = jest.fn();
    wrap(<OrderDrillItem item={item} learnedLang="es" contentLang="en" lessonItems={lesson.items} onDone={onDone} />);
    expect(screen.getByText(item.prompt.en)).toBeTruthy();
    expect(screen.getAllByText('tenemos').length).toBeGreaterThan(0);
    for (const w of build) fireEvent.press(screen.getAllByText(w)[0]);
    fireEvent.press(screen.getByText('Check'));
    fireEvent.press(screen.getByText(/Next/));
    expect(speak).not.toHaveBeenCalled();
    return onDone;
  };

  it('the sibling form in place of the right one is a wrong answer', () => {
    const build = tileWords(item.es).map((w) => (w === 'tengo' ? 'tenemos' : w));
    expect(play(build)).toHaveBeenCalledWith(false, undefined, expect.any(String));
  });

  it('the right answer is right', () => {
    expect(play(tileWords(item.es))).toHaveBeenCalledWith(true, undefined, expect.any(String));
  });
});
