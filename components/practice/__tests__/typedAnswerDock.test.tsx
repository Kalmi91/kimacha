// Item 30: with the keyboard open on a typed answer (Situations "Say it", Small talk "The app asks") the scroller goes to its end,
// so the answer field ends above the docked Check bar; the same when the keyboard closes (nothing hidden behind the bar).

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { act, fireEvent, render } from '@testing-library/react-native';
import { DeviceEventEmitter, ScrollView, StyleSheet, Text } from 'react-native';

import GameFrame from '@/components/practice/GameFrame';
import SituationGame from '@/components/practice/SituationGame';
import SmallTalkGame from '@/components/practice/SmallTalkGame';
import { getDb } from '@/lib/database';
import { SITUATIONS, SITUATIONS_MODE, savedSituation, startSituation } from '@/lib/practice/situations';
import { SMALLTALK_MODE, savedSmallTalk, smalltalkTopics, startSmallTalk } from '@/lib/practice/smalltalk';
import { saveResumeValue } from '@/lib/resumeStore';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const scrollToEnd = ScrollView.prototype.scrollToEnd as unknown as jest.Mock;
const dock = { testID: 'frame-dock', label: 'Go', tone: 'check' as const, onPress: () => {} };
const kb = async (open: boolean) => {
  await act(async () => { DeviceEventEmitter.emit(open ? 'keyboardDidShow' : 'keyboardDidHide', { endCoordinates: { height: open ? 300 : 0 } }); });
  await flush();
};
const mount = async (node: React.ReactElement) => {
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
};

beforeEach(async () => {
  scrollToEnd.mockClear();
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await saveResumeValue(getDb(), SITUATIONS_MODE, null);
  await saveResumeValue(getDb(), SMALLTALK_MODE, null);
});

afterEach(() => {
  // the keyboard is shared by the tests of a file: none leaves it open for the next one
  act(() => { DeviceEventEmitter.emit('keyboardDidHide', {}); });
});

describe('GameFrame keepFieldAboveDock', () => {
  const frame = (on: boolean) => (
    <GameFrame testID="frame" target="es" currentCard="test" dock={dock} scrollToEndOnDock={false} keepFieldAboveDock={on}>
      <Text>content</Text>
    </GameFrame>
  );

  it('on: the keyboard opening and closing sends the scroller to its end', async () => {
    const view = await mount(frame(true));
    await kb(true);
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    await kb(false);
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('off (default): the keyboard does not move the scroller', async () => {
    const view = await mount(frame(false));
    await kb(true);
    expect(scrollToEnd).not.toHaveBeenCalled();
    view.unmount();
  });
});

// Speak tab, 2026-12-30: the third answer of a story pushed the field behind the keys, Android panned the window to it and the
// footer stood mid-screen. The chat has to end above the footer, so the focused field can never lie behind the keys.
describe('GameFrame with a footer and the keyboard open', () => {
  const layout = (node: Parameters<typeof fireEvent>[0], y: number, height: number) =>
    fireEvent(node, 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y, width: 360, height } } });
  const open = async (frameH: number) => {
    const view = await mount(
      <GameFrame testID="frame" target="es" currentCard="test" hideLevelCounter footer={<Text>Check</Text>} scrollKey={1}>
        <Text>content</Text>
      </GameFrame>,
    );
    act(() => {
      layout(view.getByTestId('frame'), 0, frameH);
      layout(view.UNSAFE_getByType(ScrollView), 60, frameH - 60);
      layout(view.getByTestId('game-footer'), 0, 120);
    });
    scrollToEnd.mockClear();
    await kb(true);
    const { style, contentContainerStyle } = view.UNSAFE_getByType(ScrollView).props;
    const lift = StyleSheet.flatten(view.getByTestId('game-footer').props.style).bottom as number;
    const margin = StyleSheet.flatten(style).marginBottom;
    const padding = StyleSheet.flatten(contentContainerStyle).paddingBottom;
    view.unmount();
    return { lift, margin, padding };
  };

  it('the chat ends at the top of the footer and goes to its end', async () => {
    const { lift, margin, padding } = await open(700);
    expect(lift).toBeGreaterThanOrEqual(300);
    expect(margin).toBe(120 + lift);
    expect(padding).toBe(0);
    expect(scrollToEnd).toHaveBeenCalled();
  });

  it('a phone too small for the field above the footer keeps the full chat (Android pans to the field)', async () => {
    const { lift, margin, padding } = await open(500);
    expect(margin).toBe(0);
    expect(padding).toBe(120 + lift);
  });
});

describe('the typed answer keeps its field above the Check bar', () => {
  it('Situations: typing open + keyboard opens -> scroller goes to its end', async () => {
    const family = SITUATIONS[0];
    const known = new Set(family.words.flatMap((w) => w.forms.map((f) => f.toLowerCase())));
    await saveResumeValue(getDb(), SITUATIONS_MODE, savedSituation({ ...startSituation(family, known, 11), step: 'say', index: 0 }));
    const view = await mount(<SituationGame />);
    fireEvent.press(view.getByTestId('situations-type'));
    await flush();
    scrollToEnd.mockClear();
    await kb(true);
    expect(scrollToEnd).toHaveBeenCalled();
    view.unmount();
  });

  it('Small talk: "The app asks" typing + keyboard opens -> scroller goes to its end', async () => {
    const topic = smalltalkTopics('es')[0];
    await saveResumeValue(getDb(), SMALLTALK_MODE, savedSmallTalk({ ...startSmallTalk(topic, 11), step: 'asks', index: 0 }));
    const view = await mount(<SmallTalkGame />);
    const type = view.queryByTestId('smalltalk-type');
    if (type) { fireEvent.press(type); await flush(); }
    scrollToEnd.mockClear();
    await kb(true);
    expect(scrollToEnd).toHaveBeenCalled();
    view.unmount();
  });
});

// Emulator check, 720 x 1280, 2027-01-01: header, keys and Check left 28 dp for the field of a dictation, which is twice as tall.
describe('GameFrame level counter while typing', () => {
  const layout = (node: Parameters<typeof fireEvent>[0], y: number, height: number) =>
    fireEvent(node, 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y, width: 360, height } } });
  const open = async (frameH: number) => {
    const view = await mount(<GameFrame testID="frame" target="es" currentCard="test" dock={dock}><Text>content</Text></GameFrame>);
    layout(view.getByTestId('frame'), 0, frameH);
    layout(view.getByTestId('game-counter-row'), 56, 46);
    await flush();
    return view;
  };
  const away = (view: Awaited<ReturnType<typeof open>>) =>
    StyleSheet.flatten(view.getByTestId('game-counter-row', { includeHiddenElements: true }).props.style).display === 'none';

  it('a low phone: it goes away with the keyboard, stays away once it has no height, and comes back after', async () => {
    const view = await open(496);
    expect(away(view)).toBe(false);
    await kb(true);
    expect(away(view)).toBe(true);
    layout(view.getByTestId('game-counter-row', { includeHiddenElements: true }), 56, 0);
    await flush();
    expect(away(view)).toBe(true);
    await kb(false);
    expect(away(view)).toBe(false);
    view.unmount();
  });

  it('a phone with room for the field: it stays', async () => {
    const view = await open(700);
    await kb(true);
    expect(away(view)).toBe(false);
    view.unmount();
  });
});
