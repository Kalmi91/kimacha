// The 7-day chart of the Progress tab: every form of it, the day's box on a tap, and what was not done.
import { fireEvent, render } from '@testing-library/react-native';

import WeekChart from '@/components/stats/WeekChart';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { SOURCES, sourcesFor, type ChartDay } from '@/lib/stats/weekChart';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);
const DAYS: ChartDay[] = Array.from({ length: 7 }, (_, n) => ({ date: `2026-12-${24 + n}`, total: 30, parts: [10, 5, n, 0, 0], other: 15 - n }));

const open = async (skin: SkinId, target: 'es' | 'de' = 'es') => {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider><WeekChart days={DAYS} target={target} /></ThemeProvider>);
  await flush();
  return view;
};

beforeEach(() => setLanguage('en'));
afterAll(async () => { await getDb().setSkin('brutal'); });

it.each(['brutal', 'night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: a tap opens the numbers of a day, a second one closes them', async (skin) => {
  const view = await open(skin);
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

it('German has no listening and speaking of its own: the box does not name them', async () => {
  const view = await open('night', 'de');
  fireEvent.press(view.getByTestId('week-chart-day-2026-12-24'));
  expect(view.getByTestId('week-chart-tip-words')).toBeTruthy();
  for (const source of SOURCES) expect(!!view.queryByTestId(`week-chart-tip-${source}`)).toBe(sourcesFor('de').includes(source));
  view.unmount();
});
