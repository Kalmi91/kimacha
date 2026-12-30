// A wrong answer in the four looks: the look's sad figure, the words in the look's colour, plain paper with a frame
// of that colour. A right answer, an exam verdict, an old look and My mix keep what they had.
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
const mockWindow = { width: 390, height: 844, fontScale: 1, scale: 3 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { render, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as RN from 'react-native';

import ResultBadge from '@/components/ResultBadge';
import { MockResultView } from '@/components/exam/MockResultView';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { SAD_ART } from '@/constants/lookArt';
import { SKINS, contrastRatio, type SkinId, type SkinSelection } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import type { MockResult } from '@/lib/exam/mock/score';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);
const flush = makeFlush(6);
const LOOKS = [['night', 'night', '#F87171'], ['vonal', 'line', '#D73D28'], ['edes', 'sweet', '#B5135B'], ['radio', 'radio', '#A83A2C'], ['verseny', 'race', '#A02A08'], ['nepi', 'folk', '#FF9DB0']] as const;

async function draw(skin: SkinSelection, ui: React.ReactElement) {
  await getDb().setGrammarPalette('brand');
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{ui}</ThemeProvider>);
  await flush();
  const flat = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style);
  const color = (text: string | RegExp) => StyleSheet.flatten(view.getByText(text).props.style).color;
  return { view, flat, color };
}
const colorsOf = (skin: SkinId) => SKINS[skin].colors[SKINS[skin].modes[0]]!;
const both = (
  <>
    <AnswerFeedbackBox correct={false} frame testID="framed" badgeTestID="framed-title" badgeLabel="Not quite" />
    <AnswerFeedbackBox correct={false} testID="strip" badgeTestID="strip-title" badgeLabel="Not quite" />
  </>
);

let scheme: jest.SpyInstance;
beforeEach(() => {
  Object.assign(mockWindow, { height: 844, fontScale: 1 });
  scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
});
afterEach(() => scheme.mockRestore());

it.each(LOOKS)('%s: in the Sentences tab the words stand alone, without the figure', async (skin, _look, tone) => {
  const { view, color } = await draw(skin, <ResultBadge correct={false} noFigure label="Not quite" testID="alone" />);
  expect(color('Not quite')).toBe(tone);
  expect(view.queryByTestId('sad-figure')).toBeNull();
});

it.each(LOOKS)('%s: both boxes show its figure, the words in its colour on plain paper', async (skin, look, tone) => {
  const { view, flat } = await draw(skin, both);
  await waitFor(() => expect(view.getAllByTestId('sad-figure')).toHaveLength(2));
  for (const figure of view.getAllByTestId('sad-figure')) {
    expect(figure.props.source).toEqual(SAD_ART[look].source);
    expect(figure.props.accessible).toBe(false);
  }
  expect(flat('framed')).toMatchObject({ borderWidth: 2, borderColor: tone });
  // Night's framed box stays filled (an older rule); its words stand on a plain plate.
  if (look !== 'night') expect(flat('framed').backgroundColor).toBe(colorsOf(skin).paper);
  expect(flat('framed-title').backgroundColor).toBe(colorsOf(skin).paper);
  const framed = within(view.getByTestId('framed-title'));
  expect(framed.queryByText('✗')).toBeNull();
  expect(StyleSheet.flatten(framed.getByText('Not quite').props.style).color).toBe(tone);
  expect(flat('strip-title').color).toBe(tone);
  expect(contrastRatio(tone, colorsOf(skin).paper)).toBeGreaterThanOrEqual(4.5);
  if (look === 'night') {
    expect(flat('strip')).toMatchObject({ borderLeftWidth: 6, borderLeftColor: tone });
    expect(within(view.getByTestId('strip')).getByText(/^✗ Not quite$/)).toBeTruthy();
    expect(contrastRatio(tone, colorsOf(skin).extra!.feedbackPaper)).toBeGreaterThanOrEqual(4.5);
  } else {
    expect(flat('strip')).toMatchObject({ borderWidth: 2, borderColor: tone, backgroundColor: colorsOf(skin).paper });
    expect(view.getByTestId('strip-title').props.children).toBe('Not quite');
  }
  view.unmount();
});

it.each(LOOKS)('%s: a right answer has no figure', async (skin) => {
  const { view } = await draw(skin, (
    <>
      <AnswerFeedbackBox correct frame />
      <AnswerFeedbackBox correct />
      <ResultBadge correct />
    </>
  ));
  expect(view.queryByTestId('sad-figure')).toBeNull();
  view.unmount();
});

it.each(LOOKS)('%s: the verdict of a test or an exam keeps its label', async (skin) => {
  const result = { passed: false, provisional: false, rule: { kind: 'total' }, skills: [] } as unknown as MockResult;
  const { view } = await draw(skin, (
    <>
      <AnswerFeedbackBox verdict correct={false} badgeLabel="Not yet passed" />
      <ResultBadge verdict correct={false} label="Failed" />
      <MockResultView result={result} timedOut={false} onReview={() => {}} onRetry={() => {}} onExit={() => {}} />
    </>
  ));
  expect(view.getByTestId('mock-verdict')).toBeTruthy();
  expect(view.queryByTestId('sad-figure')).toBeNull();
  view.unmount();
});

it('the wrong pair of matching has the figure beside the words', async () => {
  const { view, flat } = await draw('vonal', <AnswerFeedbackBox beside correct={false} testID="match" />);
  await waitFor(() => expect(flat('sad-head').flexDirection).toBe('row'));
  view.unmount();
});

it.each([['a high screen', 844, 1, 60], ['a low screen', 640, 1, 44], ['a large font', 844, 1.3, 44]] as const)('the figure is smaller where there is no room: %s', async (_name, height, fontScale, tall) => {
  Object.assign(mockWindow, { height, fontScale });
  const { view, flat } = await draw('radio', <ResultBadge correct={false} />);
  await waitFor(() => expect(flat('sad-figure').height).toBe(tall));
  view.unmount();
});

it.each([[844, undefined], [740, 'row']] as const)('screen %s high: the figure beside the words only where it is low', async (height, direction) => {
  mockWindow.height = height;
  const { view, flat } = await draw('night', <ResultBadge correct={false} testID="badge" />);
  await waitFor(() => expect(flat('badge').flexDirection).toBe(direction));
  view.unmount();
});

it('a box told to be low has the figure beside the words', async () => {
  const { view, flat } = await draw('night', <AnswerFeedbackBox beside frame correct={false} badgeTestID="badge" />);
  await waitFor(() => expect(flat('badge').flexDirection).toBe('row'));
  view.unmount();
});

it.each(['brutal', 'mix'] as const)('%s: a wrong answer is the same as before', async (skin) => {
  if (skin === 'mix') await getDb().setSkinMix({ colors: 'night', font: 'night', shape: 'night', decor: 'none' });
  const { view, flat } = await draw(skin, both);
  expect(view.queryByTestId('sad-figure')).toBeNull();
  await waitFor(() => expect(flat('framed-title').borderStyle).toBe('dashed'));
  expect(view.getAllByText('✗').length).toBeGreaterThan(0);
  view.unmount();
});
