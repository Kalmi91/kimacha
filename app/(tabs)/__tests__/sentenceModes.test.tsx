// The two modes of the Sentences tab for Spanish A1/A2 from English (components/sentences/SentenceModes.tsx), on the real word lists.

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
import { Keyboard, StyleSheet } from 'react-native';

import Colors from '@/constants/Colors';
import { pcicItemsForLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { loadAdapt } from '@/lib/sentenceAdapt';
import { currentGrowPair, wordCount, type GrowRound, type SentencePair } from '@/lib/sentenceGrow';
import { loadSentenceLevel, saveSentenceLevel } from '@/lib/sentenceLevel';
import { similarTo } from '@/lib/sentenceSimilar';
import { currentLine, findTalk, type TalkRound } from '@/lib/sentenceTalk';
import { sentenceSetFor } from '@/lib/sentenceSet';
import { sm2NewCard } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import SentencesScreen from '../sentences';

jest.setTimeout(30000);
const flush = makeFlush(20);

const KEYS = ['sentences-mode', ...['grow', 'talk', 'grow-recent', 'grow-missed', 'talk-recent', 'length'].map((k) => `sentences-${k}:en→es:A1`)];
const grow = async () => (await loadResumeValue(getDb(), 'sentences-grow:en→es:A1')) as GrowRound;
const talk = async () => (await loadResumeValue(getDb(), 'sentences-talk:en→es:A1')) as TalkRound;

beforeEach(async () => {
  mockParams = {};
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  await getDb().setGrammarPalette('classic');
  await saveSentenceLevel(getDb(), 'en→es', 'A1');
  for (const key of KEYS) await saveResumeValue(getDb(), key, null);
  const day = localDateString();
  for (const item of pcicItemsForLevel('A1').slice(0, 80)) {
    await getDb().upsertPcicCard({ ...sm2NewCard(item.id), state: 'review', interval: 3, reps: 2, due: '2099-01-01', lastReview: day, introducedAt: day });
  }
});

type Screen = ReturnType<typeof render>;
const answer = async (r: Screen, text: string) => {
  fireEvent.changeText(r.getByPlaceholderText(/^Type the sentence/), text);
  fireEvent.press(r.getByText('✓ Check'));
  await flush();
};
const goOn = async (r: Screen) => {
  fireEvent.press(r.getByText(/^Next(?! comes)/));
  await flush();
};
const rightText = (pair: SentencePair, dir: string) => (dir === 'en-es' ? pair[0] : pair[1].split(' / ')[0]);

describe('the growing sentence', () => {
  it('opens at A1, asks for Spanish first and grows with the right answers', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    // Kálmán, 2026-12-29: the field says the language, nothing repeats the word above the card.
    expect(r.getByPlaceholderText('Type the sentence here in Spanish')).toBeTruthy();
    expect(r.queryByTestId('sentence-mode-task')).toBeNull();
    expect(r.queryByTestId('sentence-mode-gloss')).toBeNull();
    expect(r.queryByText(/^Word \d of/)).toBeNull();
    const first = currentGrowPair(await grow())!;
    await answer(r, first[0]);
    await goOn(r);
    const next = await grow();
    expect(next).toMatchObject({ right: 1, answered: 1, built: [first[0]], dir: 'es-en' });
    expect(r.getByPlaceholderText('Type the sentence here in English')).toBeTruthy();
    expect(r.getAllByTestId('grow-built')).toHaveLength(1);
  });

  it('a right answer gets a green frame, not a green field', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const right = currentGrowPair(await grow())![0];
    await answer(r, right);
    const style = StyleSheet.flatten(r.getByDisplayValue(right).props.style);
    expect(style).toMatchObject({ borderColor: Colors.light.successFill, borderWidth: 2 });
    expect(style.backgroundColor).not.toBe(Colors.light.successFill);
  });

  it('a mistake asks a similar sentence, not a longer one', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const before = currentGrowPair(await grow());
    await answer(r, 'zzz');
    expect(r.getByTestId('sentence-wrong-note')).toBeTruthy();
    await goOn(r);
    const after = await grow();
    expect(currentGrowPair(after)).not.toEqual(before);
    expect(wordCount(currentGrowPair(after)![0])).toBeLessThanOrEqual(3);
    expect(after).toMatchObject({ tries: 1, right: 0 });
    expect(await loadAdapt(getDb(), 'en→es:A1')).toEqual({ len: 2, streak: -1 });
  });

  it('with no similar sentence the note says the same one comes again', async () => {
    const real = jest.requireActual('@/lib/sentenceSimilar').similarTo;
    jest.mocked(similarTo).mockReturnValue(null);
    const r = render(<SentencesScreen />);
    await flush();
    const before = currentGrowPair(await grow());
    await answer(r, 'zzz');
    expect(r.getByTestId('sentence-wrong-note').props.children).toBe('Next comes the same sentence once more');
    await goOn(r);
    expect(currentGrowPair(await grow())).toEqual(before);
    jest.mocked(similarTo).mockImplementation(real);
  });

  it('plays to the end and offers another round with other words', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const words = (await grow()).words.map((w) => w.id);
    for (let i = 0; i < 20 && !r.queryByTestId('sentence-mode-done'); i++) {
      const round = await grow();
      await answer(r, rightText(currentGrowPair(round)!, round.dir));
      await goOn(r);
    }
    expect(r.getByTestId('sentence-mode-done')).toBeTruthy();
    fireEvent.press(r.getByTestId('sentence-mode-more'));
    await flush();
    expect((await grow()).words[0].id).not.toBe(words[0]);
  });
});

describe('the row of level and modes', () => {
  it('stays when the keyboard opens, so nothing moves', async () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: (e: unknown) => void) => {
      listeners[name] = cb;
      return { remove: jest.fn() };
    }) as never);
    const r = render(<SentencesScreen />);
    await flush();
    act(() => listeners.keyboardDidShow({ endCoordinates: { height: 300 } }));
    expect(r.getByTestId('sentence-level-chip')).toBeTruthy();
    expect(r.getByTestId('sentence-mode-grow')).toBeTruthy();
    spy.mockRestore();
  });

  it('the level chip opens the levels in the place of the modes, the same level closes them', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    fireEvent.press(r.getByTestId('sentence-level-chip'));
    expect(r.queryByTestId('sentence-mode-grow')).toBeNull();
    fireEvent.press(r.getByTestId('sentences-level-A1'));
    expect(r.getByTestId('sentence-mode-grow')).toBeTruthy();
    expect(r.queryByTestId('sentences-levels')).toBeNull();
  });
});

describe('a learner who starts at A2', () => {
  it('has a growing sentence with no word learned yet', async () => {
    await getDb().resetPcicCards();
    await saveSentenceLevel(getDb(), 'en→es', 'A2');
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-mode-empty')).toBeNull();
    // not learned yet: the word and its meaning stand above the card
    expect(r.getAllByTestId('sentence-mode-gloss').length).toBeGreaterThan(0);
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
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
    expect(r.getByTestId('sentence-mode-task').props.children).toBe('What does Ana say?');
    await answer(r, ana.pair[1].split(' / ')[0]);
    await goOn(r);
    expect(r.getByTestId('sentence-mode-task').props.children).toBe('Answer in Spanish');
    r.unmount();
    const again = render(<SentencesScreen />);
    await flush();
    expect(again.getByTestId('sentence-mode-talk').props.accessibilityState.selected).toBe(true);
    expect(again.getByTestId('sentence-mode-task').props.children).toBe('Answer in Spanish');
  });
});

describe('Hungarian from Spanish', () => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
    await getDb().setOnboarding('es', 'hu');
    await getDb().setPcicLevel('A1');
    await saveSentenceLevel(getDb(), 'es→hu', 'A1');
    for (const key of KEYS) await saveResumeValue(getDb(), key.replace('en→es', 'es→hu'), null);
  });

  it('plays a round of growing sentences, then a talk with Anna', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    const round = async () => (await loadResumeValue(getDb(), 'sentences-grow:es→hu:A1')) as GrowRound;
    for (let i = 0; i < 20 && !r.queryByTestId('sentence-mode-done'); i++) {
      const now = await round();
      expect(r.getByPlaceholderText(now.dir === 'en-es' ? 'Type the sentence here in Hungarian' : 'Type the sentence here in Spanish')).toBeTruthy();
      await answer(r, rightText(currentGrowPair(now)!, now.dir));
      await goOn(r);
    }
    expect(r.getByTestId('sentence-mode-done')).toBeTruthy();
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    expect(r.getByTestId('sentence-mode-task').props.children).toBe('What does Anna say?');
  });

  it('has a growing sentence at A2 with no word learned yet', async () => {
    await saveSentenceLevel(getDb(), 'es→hu', 'A2');
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-mode-empty')).toBeNull();
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
  });
});

describe.each([
  ['hu', 'de', 'hu→de', 'Type the sentence here in German', 'Lena', 'Answer in German'],
  ['de', 'en', 'de→en', 'Type the sentence here in English', 'Emma', 'Answer in English'],
] as const)('from %s to %s', (source, target, pair, write, partner, reply) => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
    await getDb().setOnboarding(source, target);
    await getDb().setPcicLevel('A1');
    await saveSentenceLevel(getDb(), pair, 'A1');
    for (const key of KEYS) await saveResumeValue(getDb(), key.replace('en→es', pair), null);
  });

  it('plays a round with no word learned yet, then a talk', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    for (let i = 0; i < 20 && !r.queryByTestId('sentence-mode-done'); i++) {
      const now = (await loadResumeValue(getDb(), `sentences-grow:${pair}:A1`)) as GrowRound;
      if (now.dir === 'en-es') expect(r.getByPlaceholderText(write)).toBeTruthy();
      await answer(r, rightText(currentGrowPair(now)!, now.dir));
      await goOn(r);
    }
    expect(r.getByTestId('sentence-mode-done')).toBeTruthy();
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    expect(r.getByTestId('sentence-mode-task').props.children).toBe(`What does ${partner} say?`);
    const now = (await loadResumeValue(getDb(), `sentences-talk:${pair}:A1`)) as TalkRound;
    await answer(r, currentLine(now, findTalk(now.talkId, sentenceSetFor(target, source)!.talks)!)!.pair[1].split(' / ')[0]);
    await goOn(r);
    expect(r.getByTestId('sentence-mode-task').props.children).toBe(reply);
  });
});

describe('at B1', () => {
  it('has both modes for a learner with no B1 word yet', async () => {
    await saveSentenceLevel(getDb(), 'en→es', 'B1');
    for (const key of ['grow', 'talk', 'length']) await saveResumeValue(getDb(), `sentences-${key}:en→es:B1`, null);
    const r = render(<SentencesScreen />);
    await flush();
    const round = (await loadResumeValue(getDb(), 'sentences-grow:en→es:B1')) as GrowRound;
    expect(round.words).toHaveLength(3);
    expect(r.getByPlaceholderText(/^Type the sentence here/)).toBeTruthy();
    fireEvent.press(r.getByTestId('sentence-mode-talk'));
    await flush();
    expect(r.getByTestId('talk-ana')).toBeTruthy();
    expect(((await loadResumeValue(getDb(), 'sentences-talk:en→es:B1')) as TalkRound).talkId).toMatch(/^b1-/);
  });
});

describe('where the old ladder stays', () => {
  it('at B2, and back at A1 the modes are there again', async () => {
    const r = render(<SentencesScreen />);
    await flush();
    fireEvent.press(r.getByTestId('sentence-level-chip'));
    fireEvent.press(r.getByTestId('sentences-level-B2'));
    await flush();
    expect(r.queryByTestId('sentence-modes')).toBeNull();
    expect(await loadSentenceLevel(getDb(), 'en→es')).toBe('B2');
    fireEvent.press(r.getByTestId('sentences-level-A1'));
    await flush();
    expect(r.getByTestId('sentence-modes')).toBeTruthy();
  });

  it('for the words of a Practice round', async () => {
    mockParams = { focus: 'o30' };
    const r = render(<SentencesScreen />);
    await flush();
    expect(r.queryByTestId('sentence-modes')).toBeNull();
  });
});
