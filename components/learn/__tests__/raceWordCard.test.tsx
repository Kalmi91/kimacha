// The new-word card and the slanted buttons of Race day: the car, the black panel, capitals except in German, both speakers.
let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'verseny-light', skin: 'verseny', skinMix: null }) }));
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: 'verseny', decorId: 'none', mode: 'light', skin: jest.requireActual('@/constants/Skins').SKINS.verseny }) }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render } from '@testing-library/react-native';
import { Image, StyleSheet, type TextStyle } from 'react-native';

import SlantFill from '@/components/SlantFill';
import { BrutalButton } from '@/components/grammar/Brutal';
import BeginnerCard from '@/components/learn/BeginnerCard';
import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { ownWordArtFor } from '@/data/wordArt';
import type { Lang } from '@/lib/languagePair';
import { speak } from '@/lib/speech';

const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as TextStyle);
const onLearned = jest.fn();
const onNotYet = jest.fn();
// h1 has no word picture, h20011 has one
const card = (target: Lang = 'es', word = 'madre', itemId = 'h1') =>
  render(<BeginnerCard sides={{ ...sides, word }} itemId={itemId} target={target} colors={Colors['verseny-light']} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={0} />);

afterEach(() => { mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 }; });

it('a word without a drawing: the car over the black panel, the word in white capitals', () => {
  const view = card();
  expect(view.getByTestId('look-art').findByType(Image).props.source).toBe(LOOK_ART.race.source);
  expect(view.queryByTestId('word-art')).toBeNull();
  expect(flat(view.getByTestId('learn-card')).backgroundColor).toBe('#0E1116');
  expect(flat(view.getByTestId('intro-word'))).toMatchObject({ color: '#FFFFFF', textTransform: 'uppercase' });
});

it("a word with a drawing shows this look's own picture instead of the car", () => {
  const view = card('es', 'madre', 'h20011');
  expect(view.getByTestId('word-art').findByType(Image).props.source).toBe(ownWordArtFor('h20011', 'race'));
  expect(view.queryByTestId('look-art')).toBeNull();
});

it('a German word keeps its own capitals', () => {
  expect(flat(card('de', 'die Mutter').getByTestId('intro-word')).textTransform).toBe('none');
});

it('each button and each speaker does its own job', () => {
  const view = card();
  fireEvent.press(view.getByTestId('intro-not-yet'));
  expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 0]);
  fireEvent.press(view.getByTestId('intro-learned'));
  expect(onLearned).toHaveBeenCalledTimes(1);
  (speak as jest.Mock).mockClear();
  fireEvent.press(view.getByTestId('intro-speak-word'));
  fireEvent.press(view.getByTestId('intro-speak-example'));
  expect((speak as jest.Mock).mock.calls.map((c) => c[0])).toEqual(['madre', 'Es la madre.']);
});

it('a short screen drops the car, a long word gets smaller', () => {
  const short = flat(card().getByTestId('intro-word')).fontSize!;
  mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
  const view = card('es', 'electroencefalografista');
  expect(view.queryByTestId('look-art')).toBeNull();
  expect(flat(view.getByTestId('intro-word')).fontSize!).toBeLessThan(short);
});

it('a push button is slanted: its box is clear and the fill lies behind the label', () => {
  const view = render(<BrutalButton testID="go" label="Go" fill="a" onPress={() => {}} />);
  expect(flat(view.getByTestId('go'))).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0 });
  expect(view.UNSAFE_getByType(SlantFill).props).toMatchObject({ color: '#FF5A1F', cut: 12 });
});

it('on a phone the slant follows the height of the button', () => {
  const view = render(<SlantFill testID="fill" color="#FF5A1F" cut={12} />);
  fireEvent(view.getByTestId('fill'), 'layout', { nativeEvent: { layout: { width: 200, height: 90, x: 0, y: 0 } } });
  const shown = JSON.stringify(view.toJSON());
  expect(shown).toContain('"borderBottomWidth":90');
  expect(shown).toContain('"borderTopWidth":90');
});
