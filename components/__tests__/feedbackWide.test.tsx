// The feedback window on a PC: a centered 560 px box in every look (it was stretched across the window on the brutal boxes),
// the corner button in the window's corner, beside the column, and a hover state under the mouse.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-symbols/androidWeights/light', () => ({ __esModule: true, default: { name: 'light', font: 0 } }));

let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { fireEvent, render } from '@testing-library/react-native';
import { Platform, StyleSheet, type ViewStyle } from 'react-native';

import FeedbackButton from '@/components/FeedbackModal';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);
const style = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as Record<string, unknown>;

(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };
let os: { restore(): void };
beforeEach(() => {
  os = jest.replaceProperty(Platform, 'OS', 'web');
  mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
});
afterEach(() => os.restore());

async function open(skin: SkinId) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider><FeedbackButton level="A1" languagePair="en-es" currentCard="exam:A1:1" /></ThemeProvider>);
  await flush();
  return view;
}

// The outermost style that caps the window: the BrutalBox wrapper or the classic card.
function cap(view: Awaited<ReturnType<typeof open>>, id: string) {
  for (let n = view.getByTestId(id) as ReturnType<typeof view.getByTestId> | null; n; n = n.parent) if (style(n).maxWidth) return style(n).maxWidth;
  return undefined;
}

it.each([['night', 'feedback-modal'], ['edes', 'feedback-modal'], ['brutal', 'feedback-modal'], ['classic', 'feedback-box']] as const)('%s: the window is at most 560 px wide', async (skin, id) => {
  const view = await open(skin);
  fireEvent.press(view.getByLabelText('Feedback'));
  expect(cap(view, id)).toBe(560);
});

it('a phone window keeps the full width', async () => {
  mockWindow = { ...mockWindow, width: 412 };
  const view = await open('night');
  fireEvent.press(view.getByLabelText('Feedback'));
  expect(cap(view, 'feedback-modal')).toBeUndefined();
});

it('the corner button is in the corner of the window on a PC, of the screen on a phone', async () => {
  const wide = await open('night');
  expect(style(wide.getByLabelText('Feedback'))).toMatchObject({ position: 'fixed', right: 16 });
  wide.unmount();
  mockWindow = { ...mockWindow, width: 412 };
  expect(style((await open('night')).getByLabelText('Feedback'))).toMatchObject({ position: 'absolute', right: 8 });
});

it('the button changes its fill under the mouse and back', async () => {
  const view = await open('night');
  const fill = () => style(view.getByTestId('feedback-fab')).backgroundColor;
  const rest = fill();
  fireEvent(view.getByLabelText('Feedback'), 'hoverIn');
  expect(fill()).not.toBe(rest);
  fireEvent(view.getByLabelText('Feedback'), 'hoverOut');
  expect(fill()).toBe(rest);
});

it.each([['night', true], ['brutal', false]] as const)('%s: the thanks show the look\'s own picture (%s), and a tap closes them', async (skin, picture) => {
  const send = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true } as Response);
  const view = await open(skin);
  fireEvent.press(view.getByLabelText('Feedback'));
  fireEvent.changeText(view.getByPlaceholderText('Share your thoughts...'), 'hi');
  fireEvent.press(view.getByText('Send'));
  await flush();
  expect(view.getByText('Thank you!')).toBeTruthy();
  expect(view.queryAllByTestId('feedback-thanks-art')).toHaveLength(picture ? 1 : 0);
  fireEvent.press(view.getByTestId('feedback-thanks-overlay'));
  expect(view.queryByText('Thank you!')).toBeNull();
  send.mockRestore();
});
