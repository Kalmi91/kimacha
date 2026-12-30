// The 7-day chart of the Progress tab: every form of it, the day's box on a tap, and what was not done.
import { fireEvent, render } from '@testing-library/react-native';

import WeekChart from '@/components/stats/WeekChart';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import type { ChartDay } from '@/lib/stats/weekChart';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const DAYS: ChartDay[] = Array.from({ length: 7 }, (_, n) => ({ date: `2026-12-${24 + n}`, total: 30, parts: [10, 5, n, 0, 0], other: 15 - n }));

const open = async (skin: SkinId, target: 'es' | 'de' = 'es', days = DAYS) => {
  await getDb().setSkin(skin);
  const onOpen = jest.fn();
  const view = render(<ThemeProvider><WeekChart days={days} target={target} onOpen={onOpen} /></ThemeProvider>);
  await flush();
  return { view, onOpen };
};

beforeEach(() => setLanguage('en'));
afterAll(async () => { await getDb().setSkin('brutal'); });

it.each(['brutal', 'night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: a tap opens the numbers of a day, a second one closes them', async (skin) => {
  const { view } = await open(skin);
  expect(view.queryByTestId('week-chart-tip')).toBeNull();
  fireEvent.press(view.getByTestId('week-chart-day-2026-12-24'));
  expect(view.getByText('Thursday: 30 min')).toBeTruthy();
  expect(view.getByTestId('week-chart-tip-words')).toHaveTextContent('Words10 min');
  expect(view.getByTestId('week-chart-tip-sentences')).toHaveTextContent('Sentencesnot done');
  expect(view.getByTestId('week-chart-tip-other')).toHaveTextContent('Other15 min');
  fireEvent.press(view.getByTestId('week-chart-day-2026-12-24'));
  expect(view.queryByTestId('week-chart-tip')).toBeNull();
  view.unmount();
});

it('offers what was not done all week, and opens it', async () => {
  const { view, onOpen } = await open('night');
  expect(view.queryByTestId('week-chart-open-words')).toBeNull();
  expect(view.getByTestId('week-chart-open-listening')).toBeTruthy();
  fireEvent.press(view.getByTestId('week-chart-open-speaking'));
  expect(onOpen).toHaveBeenCalledWith('speaking');
  view.unmount();
});

it('offers nothing while no minute of the week has a source', async () => {
  const { view } = await open('night', 'es', DAYS.map((d) => ({ ...d, parts: [0, 0, 0, 0, 0], other: d.total })));
  expect(view.queryByTestId('week-chart-missed')).toBeNull();
  view.unmount();
});

it('does not offer what the language does not have', async () => {
  const { view } = await open('night', 'de');
  expect(view.queryByTestId('week-chart-missed')).toBeNull();
  view.unmount();
});
