// The intro card component alone: three taps walk the sides, the two buttons are only on side 3, and the card's image
// shows on side 3 when the card has one.
import { fireEvent, render } from '@testing-library/react-native';
import IntroCard from '../IntroCard';
import { makeFlush } from '@/test-utils/flush';
import Colors from '@/constants/Colors';
import { setLanguage } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import type { IntroSides } from '@/lib/learn/introCard';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const image = { source: 1, width: 4, height: 3, author: 'A', license: 'CC0', sourceUrl: 'https://example.org', cropped: false } as unknown as NonNullable<IntroSides['image']>;
const base: IntroSides = { word: 'el gato', translation: 'cat', example: { text: 'El gato duerme.', translation: 'The cat sleeps.' } };

const show = async (sides: IntroSides, extra: Partial<React.ComponentProps<typeof IntroCard>> = {}) => {
  const onLearned = jest.fn();
  const onNotYet = jest.fn();
  const view = render(
    <ThemeProvider>
      <IntroCard sides={sides} target="es" colors={Colors.light} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={76} {...extra} />
    </ThemeProvider>,
  );
  await makeFlush(6)();
  return { view, onLearned, onNotYet };
};

beforeEach(() => setLanguage('en'));

it('starts on side 1 with the word only, and every tap moves one side on', async () => {
  const { view } = await show(base);
  expect(view.getByTestId('intro-word')).toHaveTextContent('el gato');
  expect(view.queryByTestId('intro-translation')).toBeNull();
  fireEvent.press(view.getByTestId('intro-word'));
  expect(view.getByTestId('intro-translation')).toHaveTextContent('cat');
  expect(view.queryByTestId('intro-example')).toBeNull();
  fireEvent.press(view.getByTestId('intro-translation'));
  expect(view.getByTestId('intro-example')).toHaveTextContent('El gato duerme.');
  expect(view.getByTestId('intro-example-translation')).toHaveTextContent('The cat sleeps.');
  expect(view.getByTestId('intro-word')).toBeTruthy();
  expect(view.getByTestId('intro-translation')).toBeTruthy();
});

it('the buttons are only on side 3: "I learned it" and "Not yet" call their handlers', async () => {
  const { view, onLearned, onNotYet } = await show(base);
  expect(view.queryByTestId('intro-learned')).toBeNull();
  expect(view.queryByTestId('intro-not-yet')).toBeNull();
  fireEvent.press(view.getByTestId('intro-next'));
  expect(view.queryByTestId('intro-learned')).toBeNull();
  fireEvent.press(view.getByTestId('intro-next'));
  expect(view.queryByTestId('intro-next')).toBeNull();
  fireEvent.press(view.getByTestId('intro-not-yet'));
  expect(onNotYet).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByTestId('intro-learned'));
  expect(onLearned).toHaveBeenCalledTimes(1);
});

it('side 3 shows the image when the card has one, and not before', async () => {
  const { view } = await show({ ...base, image });
  expect(view.queryByTestId('learn-image')).toBeNull();
  fireEvent.press(view.getByTestId('intro-next'));
  expect(view.queryByTestId('learn-image')).toBeNull();
  fireEvent.press(view.getByTestId('intro-next'));
  expect(view.getByTestId('learn-image')).toBeTruthy();
});

it('a card without an image or an example still reaches the buttons on side 3', async () => {
  const { view } = await show({ word: 'sí', translation: 'yes' });
  fireEvent.press(view.getByTestId('intro-next'));
  fireEvent.press(view.getByTestId('intro-next'));
  expect(view.queryByTestId('learn-image')).toBeNull();
  expect(view.queryByTestId('intro-example')).toBeNull();
  expect(view.getByTestId('intro-learned')).toBeTruthy();
  expect(view.getByTestId('intro-not-yet')).toBeTruthy();
});

it('the labels follow the interface language: hu, es, de', async () => {
  for (const [lang, learned, notYet] of [['hu', 'Megtanultam', 'Még nem'], ['es', 'Ya lo aprendí', 'Todavía no'], ['de', "Ich hab's gelernt", 'Noch nicht']] as const) {
    setLanguage(lang);
    const { view } = await show(base);
    fireEvent.press(view.getByTestId('intro-next'));
    fireEvent.press(view.getByTestId('intro-next'));
    expect(view.getByTestId('intro-learned')).toHaveTextContent(new RegExp(learned));
    expect(view.getByTestId('intro-not-yet')).toHaveTextContent(new RegExp(notYet));
    view.unmount();
  }
});
