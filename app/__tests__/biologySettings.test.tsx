const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...require('@/test-utils/mocks').focusEffectRouterMock(),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));

import { Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { makeFlush } from '@/test-utils/flush';
import { BIOLOGY_WORD_COUNT } from '@/lib/biology/count';
import { getBiologyEnabled } from '@/lib/biology/storage';
import SettingsScreen from '../settings-learning';
const flush = makeFlush(8);

describe('Settings: Biología switch and deck row', () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOS;
  });

  it('on the phone: the switch defaults off, the deck row is hidden until it is on, and the choice persists', async () => {
    await getDb().setOnboarding('en', 'es');
    const first = render(<SettingsScreen />);
    await flush();
    expect(first.getByTestId('settings-biology').props.value).toBe(false);
    expect(first.queryByTestId('settings-biology-deck')).toBeNull();

    fireEvent(first.getByTestId('settings-biology'), 'valueChange', true);
    await flush();
    expect(await getBiologyEnabled()).toBe(true);
    expect(first.getByTestId('settings-biology-deck')).toBeTruthy();
    expect(first.getByText(`Biología: 1.1 Ecología (${BIOLOGY_WORD_COUNT})`)).toBeTruthy();
    first.unmount();

    const second = render(<SettingsScreen />);
    await flush();
    expect(second.getByTestId('settings-biology').props.value).toBe(true);
    expect(second.getByTestId('settings-biology-deck')).toBeTruthy();

    fireEvent(second.getByTestId('settings-biology'), 'valueChange', false);
    await flush();
    expect(second.queryByTestId('settings-biology-deck')).toBeNull();
    expect(await getBiologyEnabled()).toBe(false);
  });

  it('on web: neither the switch nor the deck row is shown', async () => {
    Platform.OS = 'web';
    await getDb().setOnboarding('en', 'es');
    const view = render(<SettingsScreen />);
    await flush();
    expect(view.queryByTestId('settings-biology')).toBeNull();
    expect(view.queryByTestId('settings-biology-deck')).toBeNull();
  });
});
