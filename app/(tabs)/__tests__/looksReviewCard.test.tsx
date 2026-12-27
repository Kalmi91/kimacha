// Slice 5 of the looks, the small findings: the focus frame of the answer box, "new word" for a screen reader, and the
// Next button on a low laptop window.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));

let mockWindow = { width: 1280, height: 720, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';

import AnswerInput from '@/components/learn/AnswerInput';
import BeginnerCard from '@/components/learn/BeginnerCard';
import DockedAction from '@/components/learn/DockedAction';
import Colors from '@/constants/Colors';
import type { SkinId } from '@/constants/Skins';
import { contrastRatio } from '@/lib/contrast';
import { getDb } from '@/lib/database';
import en from '@/lib/i18n/en';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);
const flat = (node: { props: { style?: unknown } }) => RN.StyleSheet.flatten(node.props.style as RN.ViewStyle) as Record<string, unknown>;

async function show(skin: SkinId, node: React.ReactElement) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
}

afterEach(() => {
  mockWindow = { width: 1280, height: 720, scale: 1, fontScale: 1 };
});

describe('R6: the focused answer box', () => {
  it.each([
    ['edes', '#B5135B'],
    ['vonal', '#15171C'],
    ['radio', '#1F5A4A'],
  ] as const)('%s: a frame of its own colour, at least 3:1 on white', async (skin, color) => {
    const view = await show(skin, <AnswerInput target="es" cardKey="k" value="" onChangeText={() => {}} />);
    const input = view.UNSAFE_getByType(TextInput);
    fireEvent(input, 'focus');
    expect(flat(view.UNSAFE_getByType(TextInput))).toMatchObject({ borderColor: color, borderWidth: 2 });
    expect(contrastRatio(color, '#FFFFFF')).toBeGreaterThanOrEqual(3);
  });
});

const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
const card = <BeginnerCard sides={sides} itemId="h6210" target="es" colors={Colors.light} onLearned={() => {}} onNotYet={() => {}} onDockHeight={() => {}} dockH={0} />;

describe('R7: a screen reader hears that the word is new', () => {
  it('line: in the label of the word, no visible badge', async () => {
    const view = await show('vonal', card);
    expect(view.getByTestId('intro-word').props.accessibilityLabel).toBe(`${en.pcic.newWord}: madre`);
    expect(view.queryByText(en.pcic.newWord)).toBeNull();
  });

  it.each([['night', en.pcic.newWord], ['edes', en.pcic.newWord], ['radio', en.pcic.newWord]] as const)('%s: the badge is a text that is read', async (skin, badge) => {
    expect((await show(skin, card)).getByText(badge)).toBeTruthy();
  });
});

// A bare "I" above "yo" looked like a text cursor: beginners thought they had to type there.
describe('the meaning reads as a meaning, not as a place to type', () => {
  it.each(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: under the word, with an equals sign', async (skin) => {
    const view = await show(skin, card);
    expect(view.getByText('= mother')).toBeTruthy();
    const order = view.UNSAFE_root.findAll((n) => typeof n.type === 'string' && ['intro-word', 'intro-translation'].includes(n.props.testID)).map((n) => n.props.testID);
    expect(order).toEqual(['intro-word', 'intro-translation']);
  });
});

describe('R12: the buttons under the card on a low window', () => {
  const dock = <DockedAction testID="next" tone="next" label="Next" onPress={() => {}} bottom={36} colors={Colors.light} inline />;

  it('below 800 px high the bar stays at the bottom of the scrolling area, on the ground colour', async () => {
    const view = await show('radio', dock);
    expect(flat(view.getByTestId('learn-dock'))).toMatchObject({ position: 'sticky', bottom: 36, maxWidth: '100%', backgroundColor: Colors.light.background });
  });

  it('on a high window it is right under the card', async () => {
    mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
    const view = await show('radio', dock);
    expect(flat(view.getByTestId('learn-dock')).position).toBe('relative');
  });
});
