// User feedback: "put the check button toward the keyboard, like on the
// cards", "make the check button always sit above the keyboard".
// The Check button of the grammar drill's type-in items (conjugation, rewriting) is the same as on the word card: a bar
// docked to the bottom of the screen (learn-dock, at the keyboard's top edge), and after Check the Next appears in the same place.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

// jest.mock factories may only touch variables prefixed with "mock".
let mockTopicId = 'ser-estar';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));

import { DeviceEventEmitter, StyleSheet, TextInput } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { buildGrammarRound } from '@/lib/games/grammarChoice';
import { getGrammarTopic, isFormItem } from '@/lib/games/content';
import { hashString } from '@/lib/shuffle';
import { speechLang } from '@/lib/languages';
import { speak } from '@/lib/speech';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

async function openKind(topic: string, kind: string) {
  mockTopicId = topic;
  const db = getDb();
  await db.setOnboarding('en', 'es');
  (db as any).__setLevelForTest('A1');
  // clean slate: the abandoned round is saved, and the web DB lives in memory between the tests
  for (const k of ['choice', 'match', 'form', 'why', 'transform']) {
    for (const suffix of ['best', 'run', 'answered', 'correct']) {
      await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `${topic}:${k}:${suffix}`, 'cleared', null);
    }
  }
  render(<GrammarLessonScreen />);
  await flush(4);
  fireEvent.press(screen.getByTestId(`grammar-start-${kind}`));
  await flush(1);
}

const dockBottom = () => StyleSheet.flatten(screen.getByTestId('learn-dock').props.style).bottom;

describe('grammar drill: the Check button docks above the keyboard', () => {
  it('conjugation (form): Check is on the docked bar, no other inline Check, after Check the Next is in the same place', async () => {
    await openKind('ser-estar', 'form');

    expect(within(screen.getByTestId('learn-dock')).getByTestId('formCheck')).toBeTruthy();
    expect(screen.getAllByTestId('formCheck')).toHaveLength(1);

    fireEvent.changeText(screen.getByTestId('formInput'), 'soy');
    fireEvent.press(within(screen.getByTestId('learn-dock')).getByTestId('formCheck'));
    await flush(1);

    expect(screen.queryByTestId('formCheck')).toBeNull();
    expect(within(screen.getByTestId('learn-dock')).getByTestId('grammar-next')).toBeTruthy();
    expect(screen.getAllByTestId('grammar-next')).toHaveLength(1);

    // Next steps to the next item, and the bar goes back to Check
    fireEvent.press(within(screen.getByTestId('learn-dock')).getByTestId('grammar-next'));
    await flush(1);
    expect(within(screen.getByTestId('learn-dock')).getByTestId('formCheck')).toBeTruthy();
  });

  it('rewrite (transform): Check is on the docked bar, after Check the Next is in the same place', async () => {
    await openKind('indefinido-10-verbos', 'transform');

    expect(within(screen.getByTestId('learn-dock')).getByTestId('transform-check')).toBeTruthy();
    expect(screen.getAllByTestId('transform-check')).toHaveLength(1);

    fireEvent.changeText(screen.getByTestId('transform-input'), 'xxx');
    fireEvent.press(within(screen.getByTestId('learn-dock')).getByTestId('transform-check'));
    await flush(1);

    expect(screen.queryByTestId('transform-check')).toBeNull();
    expect(within(screen.getByTestId('learn-dock')).getByTestId('transform-next')).toBeTruthy();
    expect(screen.getAllByTestId('transform-next')).toHaveLength(1);
  });

  it('the bar rises to the top edge of the keyboard, and without the keyboard returns to the bottom of the screen', async () => {
    await openKind('ser-estar', 'form');
    expect(dockBottom()).toBe(0);

    act(() => {
      DeviceEventEmitter.emit('keyboardDidShow', { endCoordinates: { height: 300 } });
    });
    expect(dockBottom()).toBe(300);

    act(() => {
      DeviceEventEmitter.emit('keyboardDidHide', {});
    });
    expect(dockBottom()).toBe(0);
  });
});

// User feedback: "pronounce the words here too": the conjugation drill pronounces
// the correct form after Check the same way as the word card (after a right and a wrong answer too), and the same 🔊 button can say it again.
describe('grammar drill: the correct conjugated form is spoken', () => {
  // the form block is mixed with the round seed (GrammarDrill: hashString(`${topic}:${Date.now()}`)):
  // the clock is fixed, and FIRST is the answer of the round's first form item.
  const NOW = 1700000000000;
  const FIRST = (
    buildGrammarRound(getGrammarTopic('es', 'ser-estar')!, hashString(`ser-estar:${NOW}`)).find((r) =>
      isFormItem(r.item as never)
    )!.item as { answer: string }
  ).answer;
  beforeEach(() => {
    (speak as jest.Mock).mockClear();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
  });
  afterEach(() => {
    (Date.now as jest.Mock).mockRestore();
  });

  it('after a wrong answer the correct form is spoken, the 🔊 button speaks it again', async () => {
    await openKind('ser-estar', 'form');
    expect(speak).not.toHaveBeenCalled(); // does not reveal the answer before Check

    fireEvent.changeText(screen.getByTestId('formInput'), 'xxx');
    fireEvent.press(screen.getByTestId('formCheck'));
    await flush(1);
    expect(speak).toHaveBeenCalledWith(FIRST, speechLang('es'));

    (speak as jest.Mock).mockClear();
    fireEvent.press(screen.getByTestId('form-speak'));
    expect(speak).toHaveBeenCalledWith(FIRST, speechLang('es'));
  });

  it('it is spoken after a correct answer too', async () => {
    await openKind('ser-estar', 'form');
    fireEvent.changeText(screen.getByTestId('formInput'), FIRST);
    fireEvent.press(screen.getByTestId('formCheck'));
    await flush(1);
    expect(speak).toHaveBeenCalledWith(FIRST, speechLang('es'));
  });
});

describe('grammar drill: the keyboard opens by itself on a typed task (FB610)', () => {
  it('the form field gets one delayed focus, not autoFocus', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
    await openKind('ser-estar', 'form');
    expect(screen.getByTestId('formInput').props.autoFocus).toBeFalsy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 250));
    });
    expect(focus).toHaveBeenCalled();
    focus.mockRestore();
  });
});
