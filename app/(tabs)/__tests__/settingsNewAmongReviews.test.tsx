jest.mock('expo-router', () => ({
  ...require('@/test-utils/mocks').focusEffectRouterMock(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));

import { fireEvent, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { loadNewAmongReviews } from '@/lib/learn/newAmongReviews';
import { makeFlush } from '@/test-utils/flush';
import SettingsScreen from '../../settings-learning';
const flush = makeFlush(8);

it('"New words among the reviews" shows, defaults on, and a switched-off value is kept when reopened', async () => {
  await getDb().setOnboarding('en', 'es');
  const first = render(<SettingsScreen />);
  await flush();
  expect(first.getByTestId('settings-new-among-reviews').props.value).toBe(true);
  expect(first.getByTestId('settings-new-among-reviews').props.accessibilityLabel).toBe('New words among the reviews');
  fireEvent(first.getByTestId('settings-new-among-reviews'), 'valueChange', false);
  await flush();
  expect(await loadNewAmongReviews(getDb())).toBe(false);
  first.unmount();
  const second = render(<SettingsScreen />);
  await flush();
  expect(second.getByTestId('settings-new-among-reviews').props.value).toBe(false);
});
