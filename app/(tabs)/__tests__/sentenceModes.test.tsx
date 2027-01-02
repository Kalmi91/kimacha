// The two modes of the Sentences tab, the running sentences and the conversation (components/sentences/SentenceModes.tsx), on the real word lists.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
let mockParams: { focus?: string } = {};
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/lib/sentenceSimilar', () => {
  const real = jest.requireActual('@/lib/sentenceSimilar');
  return { ...real, similarTo: jest.fn(real.similarTo) };
});
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Keyboard, ScrollView, StyleSheet } from 'react-native';

import Colors from '@/constants/Colors';
import { pcicItemsForLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { loadAdapt } from '@/lib/sentenceAdapt';
import type { SentencePair } from '@/lib/sentenceGrow';
import { similarTo } from '@/lib/sentenceSimilar';
import { currentLine, findTalk, type TalkRound } from '@/lib/sentenceTalk';
import { BACK_AFTER, type Stream } from '@/lib/sentenceStream';
import { sentenceSetFor } from '@/lib/sentenceSet';
import { sm2NewCard } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import SentencesScreen from '../sentences';

jest.setTimeout(30000);
const flush = makeFlush(20);

const KEYS = ['sentences-mode', 'sentences-stream:en→es', 'sentences-length:en→es', ...['A1', 'A2', 'B1'].flatMap((l) => [`sentences-talk:en→es:${l}`, `sentences-talk-recent:en→es:${l}`])];
const stream = async (pair = 'en→es') => (await loadResumeValue(getDb(), `sentences-stream:${pair}`)) as Stream;
const onScreen = (now: Stream): SentencePair => now.alt ?? now.task!.pair;
const talk = async () => (await loadResumeValue(getDb(), 'sentences-talk:en→es:A1')) as TalkRound;

beforeEach(async () => {
  mockParams = {};
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  await getDb().setGrammarPalette('classic');
  for (const key of KEYS) await saveResumeValue(getDb(), key, null);
  const day = localDateString();
  for (const item of pcicItemsForLevel('A1').slice(0, 80)) {
    await getDb().upsertPcicCard({ ...sm2NewCard(item.id), state: 'review', interval: 20, reps: 4, due: '2099-01-01', lastReview: day, introducedAt: day });
  }
});

type Screen = ReturnType<typeof render>;
const answer = async (r: Screen, text: string) => {
  fireEvent.changeText(r.getByPlaceholderText(/^(Type the sentence|Answer in)/), text);
  fireEvent.press(r.getByText('✓ Check'));
  await flush();
};
const goOn = async (r: Screen) => {
  fireEvent.press(r.getByText(/^Next(?! comes)/));
  await flush();
};
const rightText = (pair: SentencePair, dir: string) => (dir === 'en-es' ? pair[0] : pair[1].split(' / ')[0]);

describe('the running sentences', () => {
  it('open with no level to pick, and ask one sentence after the other', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-level-chip')).toBeNull();
    const first = await stream();
    expect(first.task).toMatchObject({ kind: 'easy', topic: expect.any(String) });
    expect(r.getByPlaceholderText('Type the sentence here in Spanish')).toBeTruthy();
    // nothing above the sentence says what it practises
    expect(r.queryByTestId('stream-tag')).toBeNull();
    expect(r.queryByText('soy / estoy')).toBeNull();
    await answer(r, onScreen(first)[0]);
    await goOn(r);
    const next = await stream();
    expect(next).toMatchObject({ right: 1, run: 1, easyRun: 1 });
    expect(next.task!.pair).not.toEqual(first.task!.pair);
    expect(r.getByTestId('stream-today').props.children).toBe('1 right sentence today');
  });

  it('a right answer gets a green frame, not a green field', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const right = onScreen(await stream())[0];
    await answer(r, right);
    const style = StyleSheet.flatten(r.getByDisplayValue(right).props.style);
    expect(style).toMatchObject({ borderColor: Colors.light.successFill, borderWidth: 2 });
    expect(style.backgroundColor).not.toBe(Colors.light.successFill);
  });

  it('a checked answer is scrolled to its end again when the bar takes its place after the keyboard', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    await answer(r, 'zzz');
    const scroller = r.UNSAFE_getAllByType(ScrollView).find((one) => one.props.onLayout && one.props.onContentSizeChange)!;
    const toEnd = jest.spyOn(scroller.instance, 'scrollToEnd').mockImplementation(() => {});
    act(() => scroller.props.onLayout());
    expect(toEnd).toHaveBeenCalled();
  });

  it('a mistake asks a similar sentence', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const before = onScreen(await stream());
    await answer(r, 'zzz');
    expect(r.getByTestId('sentence-wrong-note')).toBeTruthy();
    await goOn(r);
    const after = await stream();
    expect(onScreen(after)).not.toEqual(before);
    expect(after).toMatchObject({ tries: 1, right: 0, easyRun: 0 });
    expect(await loadAdapt(getDb(), 'en→es')).toEqual({ len: 2, streak: -1 });
    // it goes on with another similar one, not with the next sentence
    await answer(r, 'zzz');
    expect(r.getByText('Not quite')).toBeTruthy();
    await goOn(r);
    const third = await stream();
    expect(third).toMatchObject({ tries: 2, task: after.task });
    expect([before, onScreen(after)]).not.toContainEqual(onScreen(third));
  });

  it('a right similar sentence ends the practice, and the one that went wrong waits to come back', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const first = (await stream()).task!;
    // one word wrong: one word to practise
    const right = first.pair[0].replace(/[¿?.]/g, '').split(' ');
    await answer(r, [...right.slice(0, -1), 'zzz'].join(' '));
    expect(r.getByTestId('sentence-wrong-note').props.children).toMatch(new RegExp(`${right[right.length - 1]}.*\\n`, 'i'));
    await goOn(r);
    const now = await stream();
    expect(now.drill).toHaveLength(1);
    await answer(r, onScreen(now)[0]);
    await goOn(r);
    const after = await stream();
    expect(after).toMatchObject({ tries: 0, alt: null, drill: [], back: [{ pair: first.pair, left: BACK_AFTER }] });
    expect(after.task!.pair).not.toEqual(first.pair);
  });

  it('with no similar sentence the note says the same one comes again', async () => {
    const real = jest.requireActual('@/lib/sentenceSimilar').similarTo;
    jest.mocked(similarTo).mockReturnValue(null);
    const r = render(<SentencesScreen />);
    await flush();
    const before = onScreen(await stream());
    await answer(r, 'zzz');
    expect(r.getByTestId('sentence-wrong-note').props.children).toMatch(/Next comes the same sentence once more$/);
    await goOn(r);
    expect(onScreen(await stream())).toEqual(before);
    jest.mocked(similarTo).mockImplementation(real);
  });

  const asked = async (pair: SentencePair, topic: string, side: string) => {
    const r = render(<SentencesScreen />);
    await flush();
    const now = await stream();
    r.unmount();
    await saveResumeValue(getDb(), 'sentences-stream:en→es', { ...now, topic, task: { pair, dir: 'en-es', kind: 'easy', topic, side } });
    const again = render(<SentencesScreen />);
    await flush();
    return again;
  };

  it('soy for estoy: the rule is told, and the next sentence needs estoy too', async () => {
    const r = await asked(['Estoy cansado.', "I'm tired."], 'ser-estar', 'estar');
    await answer(r, 'soy cansado');
    expect(r.getByTestId('sentence-wrong-note').props.children).toMatch(/^soy, es: .*estoy, está: /);
    await goOn(r);
    const next = await stream();
    expect(next.alt![0]).toMatch(/est(oy|ás|á|amos|án)/i);
    expect(next.weak).toEqual({ 'ser-estar': 3 });
  });

  it('a slip of the finger does not spoil the sentence', async () => {
    const r = await asked(['Mi hermano es alto.', 'My brother is tall.'], 'ser-estar', 'ser');
    await answer(r, 'mi hermnao es alto');
    expect(r.getByTestId('sentence-slip-note').props.children).toContain('hermano');
    await goOn(r);
    expect(await stream()).toMatchObject({ right: 1, easyRun: 1 });
  });

  it('go on without an end', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const kinds: string[] = [];
    for (let i = 0; i < 15; i++) {
      const now = await stream();
      kinds.push(now.task!.kind);
      await answer(r, rightText(onScreen(now), now.task!.dir));
      await goOn(r);
    }
    expect(kinds).toContain('new');
    expect(r.getByTestId('stream-today').props.children).toBe('15 right sentences today');
  });
});

describe('the row of modes', () => {
  it('stays when the keyboard opens, so nothing moves', async () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: (e: unknown) => void) => {
      listeners[name] = cb;
      return { remove: jest.fn() };
    }) as never);
    const r = render(<SentencesScreen />);
    await flush();
    act(() => listeners.keyboardDidShow({ endCoordinates: { height: 300 } }));
    expect(r.getByTestId('sentence-mode-stream')).toBeTruthy();
    expect(r.getByTestId('sentence-mode-talk')).toBeTruthy();
    spy.mockRestore();
  });
});

describe('a learner with no word yet', () => {
  it.each(['A1', 'A2', 'B1', 'B2'] as const)('has a sentence at %s', async (level) => {
    await getDb().resetPcicCards();
    await getDb().setPcicLevel(level);
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-mode-empty')).toBeNull();
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
    // the new word and its meaning stand above the card
    if (level === 'A1') expect(r.getAllByTestId('sentence-mode-gloss').length).toBeGreaterThan(0);
  });
});

describe('the conversation', () => {
  it('is a choice that is kept, and runs from Ana to the learner', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    const start = await talk();
    const ana = currentLine(start, findTalk(start.talkId)!)!;
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
    await answer(r, ana.pair[1].split(' / ')[0]);
    await goOn(r);
    expect(r.getByPlaceholderText('Answer in Spanish')).toBeTruthy();
    r.unmount();
    const again = render(<SentencesScreen />);
    await flush();
    expect(again.getByTestId('sentence-mode-talk').props.accessibilityState.selected).toBe(true);
    expect(again.getByPlaceholderText('Answer in Spanish')).toBeTruthy();
  });
});

describe.each([
  ['es', 'hu', 'es→hu', 'Type the sentence here in Hungarian', 'Answer in Hungarian'],
  ['hu', 'de', 'hu→de', 'Type the sentence here in German', 'Answer in German'],
  ['de', 'en', 'de→en', 'Type the sentence here in English', 'Answer in English'],
] as const)('from %s to %s', (source, target, pair, write, reply) => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
    await getDb().setOnboarding(source, target);
    await getDb().setPcicLevel('A1');
    for (const key of KEYS) await saveResumeValue(getDb(), key.replace('en→es', pair), null);
  });

  it('runs with no word learned yet, then a talk', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    for (let i = 0; i < 8; i++) {
      const now = await stream(pair);
      if (now.task!.dir === 'en-es') expect(r.getByPlaceholderText(write)).toBeTruthy();
      await answer(r, rightText(onScreen(now), now.task!.dir));
      await goOn(r);
    }
    expect((await stream(pair)).right).toBe(8);
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
    const now = (await loadResumeValue(getDb(), `sentences-talk:${pair}:A1`)) as TalkRound;
    await answer(r, currentLine(now, findTalk(now.talkId, sentenceSetFor(target, source)!.talks)!)!.pair[1].split(' / ')[0]);
    await goOn(r);
    expect(r.getByPlaceholderText(reply)).toBeTruthy();
  });
});

describe('at B1', () => {
  it('has a talk of the level', async () => {
    await getDb().setPcicLevel('B1');
    const r = render(<SentencesScreen />);
    await flush();
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    expect(r.getByTestId('talk-ana')).toBeTruthy();
    expect(((await loadResumeValue(getDb(), 'sentences-talk:en→es:B1')) as TalkRound).talkId).toMatch(/^b1-/);
  });
});

describe('where the old ladder stays', () => {
  it('for the words of a Practice round', async () => {
    mockParams = { focus: 'o30' };
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-modes')).toBeNull();
  });
});
