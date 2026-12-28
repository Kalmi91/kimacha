// The day's greeting speaks the language being learned, also for a new learner, who picks it after this has mounted.
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/headerGap', () => ({ addHeaderGap: () => () => {}, measureHeaderRow: (_origin: unknown, done: (row: object) => void) => done({ end: 344, y: 8, height: 48 }) }));
jest.mock('@/lib/usageTimer', () => ({ onActiveMinute: () => () => {}, onUsageMilestone: () => () => {}, onDayRollover: () => () => {} }));

import { act, render } from '@testing-library/react-native';

import { stringsFor } from '@/lib/i18n';
import { LearnerProvider, LearnerStore } from '@/lib/learner';
import UsageToast from '../UsageToast';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);

it('waits for the onboarding, then greets in the picked language', async () => {
  const store = new LearnerStore();
  const ui = (hidden: boolean) => (
    <LearnerProvider store={store}>
      <UsageToast hidden={hidden} route={hidden ? 'onboarding' : '(tabs)'} />
    </LearnerProvider>
  );
  const screen = render(ui(true));
  await flush();
  await act(async () => {
    await store.setOnboarding('en', 'hu');
  });
  await flush();
  screen.rerender(ui(false));
  expect(await screen.findByText(stringsFor('hu').usage.dailyGreeting, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText(stringsFor('es').usage.dailyGreeting, { includeHiddenElements: true })).toBeNull();
  screen.unmount();
});
