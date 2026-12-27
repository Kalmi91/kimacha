// A wrong word in the looks: the word's picture runs across the top of the box with "Not quite" as a small label on it.
// It gives up the height the phone does not have, and goes when too little is left; the label always stays.
const mockWindow = { width: 412, height: 915, fontScale: 1, scale: 3 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import type { AnswerPictureProps } from '@/components/AnswerPicture';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import type { SkinId } from '@/constants/Skins';
import { makeFlush } from '@/test-utils/flush';

const source = { uri: 'dog' };
async function draw(skin: SkinId, picture: AnswerPictureProps | null, correct = false) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider><AnswerFeedbackBox frame correct={correct} testID="box" badgeTestID="badge" badgeLabel="Not quite" picture={picture} /></ThemeProvider>);
  await makeFlush(6)();
  return view;
}
type View = Awaited<ReturnType<typeof draw>>;
const measure = (view: View, width: number) => fireEvent(view.getByTestId('answer-word-art'), 'layout', { nativeEvent: { layout: { width, height: 0 } } });
const size = (view: View) => StyleSheet.flatten(view.getByTestId('word-art').props.style);

it.each(['night', 'vonal', 'edes', 'radio', 'verseny'] as const)('%s: the picture fills the width of the box, the small label is on it', async (skin) => {
  const view = await draw(skin, { source });
  await waitFor(() => expect(StyleSheet.flatten(view.getByTestId('sad-figure').props.style).height).toBe(22));
  expect(within(view.getByTestId('badge')).getByText('Not quite')).toBeTruthy();
  expect(StyleSheet.flatten(view.getByTestId('badge').props.style).marginTop).toBeLessThan(0);
  measure(view, 348);
  expect(size(view)).toMatchObject({ width: 348, height: 180 });
  view.unmount();
});

it('gives up the missing height and keeps its proportions', async () => {
  const view = await draw('radio', { source });
  measure(view, 348);
  view.rerender(<ThemeProvider><AnswerFeedbackBox frame correct={false} picture={{ source, shrink: 90 }} /></ThemeProvider>);
  await waitFor(() => expect(size(view)).toMatchObject({ width: 174, height: 90 }));
  view.rerender(<ThemeProvider><AnswerFeedbackBox frame correct={false} badgeTestID="badge" picture={{ source, shrink: 130 }} /></ThemeProvider>);
  await waitFor(() => expect(view.queryByTestId('answer-word-art')).toBeNull());
  expect(view.getByTestId('badge')).toBeTruthy();
  view.unmount();
});

it('a card told to shrink before it was measured still gets its picture', async () => {
  const view = await draw('radio', { source, shrink: 60 });
  await waitFor(() => expect(view.getByTestId('badge')).toBeTruthy());
  expect(view.queryByTestId('answer-word-art')).toBeNull();
  // 316 inside the padding = 348 inside the frame
  fireEvent(view.getByTestId('badge'), 'layout', { nativeEvent: { layout: { width: 316, height: 30 } } });
  expect(size(view)).toMatchObject({ width: 232, height: 120 });
  view.unmount();
});

it('a word without a picture shows the label alone, a right answer keeps its badge', async () => {
  const wrong = await draw('edes', null);
  await waitFor(() => expect(StyleSheet.flatten(wrong.getByTestId('sad-figure').props.style).height).toBe(22));
  expect(wrong.queryByTestId('answer-word-art')).toBeNull();
  wrong.unmount();
  const right = await draw('edes', { source }, true);
  expect(right.queryByTestId('answer-word-art')).toBeNull();
  expect(right.getByText('✓')).toBeTruthy();
  right.unmount();
});
