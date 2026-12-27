// The new-word card of Folk night: a garland above and below the word, no picture of another look, both speakers.
let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'nepi-dark', skin: 'nepi', skinMix: null }) }));
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ id: 'nepi', decorId: 'none', mode: 'dark', skin: jest.requireActual('@/constants/Skins').SKINS.nepi }) }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render } from '@testing-library/react-native';
import { Image, StyleSheet, type TextStyle } from 'react-native';

import BeginnerCard from '@/components/learn/BeginnerCard';
import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { speak } from '@/lib/speech';

const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as TextStyle);
const onLearned = jest.fn();
const onNotYet = jest.fn();
// h20011 has a word picture in the other looks
const card = (word = 'madre') =>
  render(<BeginnerCard sides={{ ...sides, word }} itemId="h20011" target="es" colors={Colors['nepi-dark']} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={0} />);

afterEach(() => { mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 }; });

it('the garland above the word and mirrored below it, no picture of another look', () => {
  const view = card();
  const [above, below] = ['look-art', 'look-art-below'].map((id) => view.getByTestId(id).findByType(Image).props);
  expect([above.source, below.source]).toEqual([LOOK_ART.folk.source, LOOK_ART.folk.source]);
  expect(flat({ props: above }).transform).toBeUndefined();
  expect(flat({ props: below }).transform).toEqual([{ scaleY: -1 }]);
  expect(view.queryByTestId('word-art')).toBeNull();
  expect(flat(view.getByTestId('intro-word')).color).toBe('#FFF3E0');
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

it('a short screen drops the garlands, a long word gets smaller', () => {
  const short = flat(card().getByTestId('intro-word')).fontSize!;
  mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
  const view = card('electroencefalografista');
  expect(view.queryByTestId('look-art')).toBeNull();
  expect(view.queryByTestId('look-art-below')).toBeNull();
  expect(flat(view.getByTestId('intro-word')).fontSize!).toBeLessThan(short);
});
