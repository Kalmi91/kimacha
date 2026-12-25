// The sheet and the settings row of the self-update: when they show, what a tap does.
import { fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';

let mockState: Record<string, unknown> = { step: 'idle' };
let mockSegments = ['(tabs)'];
const mockLib = { checkForUpdate: jest.fn(), installApk: jest.fn(), restartToUpdate: jest.fn(), resumeInstall: jest.fn() };
jest.mock('@/lib/selfUpdate', () => ({
  checkForUpdate: (byHand?: boolean) => mockLib.checkForUpdate(byHand),
  installApk: () => mockLib.installApk(),
  restartToUpdate: () => mockLib.restartToUpdate(),
  resumeInstall: () => mockLib.resumeInstall(),
  useSelfUpdate: () => mockState,
  apkBytes: (apk: { parts: { bytes: number }[] }) => apk.parts.reduce((sum, part) => sum + part.bytes, 0),
}));
jest.mock('expo-router', () => ({ useSegments: () => mockSegments }));

import SelfUpdateRow from '@/components/settings/SelfUpdateRow';
import SelfUpdateSheet from '@/components/SelfUpdateSheet';
import { BrutalBox } from '@/components/grammar/Brutal';

const apk = { versionCode: 166, version: '4.5.0', parts: [{ bytes: 394e6, sha256: '' }] };
beforeEach(() => {
  jest.clearAllMocks();
  mockSegments = ['(tabs)'];
});

it('looks for an update at the start and shows nothing while there is none', () => {
  mockState = { step: 'latest' };
  const view = render(<SelfUpdateSheet waiting={false} />);
  expect(mockLib.checkForUpdate).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId('self-update')).toBeNull();
});

it('a downloaded update can be started at once or put away', () => {
  mockState = { step: 'restart' };
  const view = render(<SelfUpdateSheet waiting={false} />);
  fireEvent.press(view.getByTestId('self-update-go'));
  expect(mockLib.restartToUpdate).toHaveBeenCalled();
  fireEvent.press(view.getByTestId('self-update-later'));
  expect(view.queryByTestId('self-update')).toBeNull();
});

it('never comes up over a lesson or another sheet', () => {
  mockState = { step: 'restart' };
  expect(render(<SelfUpdateSheet waiting />).queryByTestId('self-update')).toBeNull();
  mockSegments = ['exam'];
  expect(render(<SelfUpdateSheet waiting={false} />).queryByTestId('self-update')).toBeNull();
});

it('an APK is offered with its size; put away, it is back once the settings row starts it', () => {
  mockState = { step: 'apk', apk };
  const view = render(<SelfUpdateSheet waiting={false} />);
  expect(view.getByTestId('self-update-text')).toHaveTextContent(/394 MB/);
  fireEvent.press(view.getByTestId('self-update-later'));
  mockState = { step: 'downloading', apk, done: 197e6 };
  view.rerender(<SelfUpdateSheet waiting={false} />);
  expect(view.getByTestId('self-update-text')).toHaveTextContent('197 / 394 MB');
  expect(view.queryByTestId('self-update-go')).toBeNull();
});

it('a download that failed shows the cat and a retry', () => {
  mockState = { step: 'failed', apk };
  const view = render(<SelfUpdateSheet waiting={false} />);
  expect(view.getByTestId('self-update-trouble')).toBeTruthy();
  fireEvent.press(view.getByTestId('self-update-go'));
  expect(mockLib.installApk).toHaveBeenCalled();
});

it('the settings row looks for an update, then goes on with what was found; the cat only after a tap', () => {
  const Row = ({ onPress, children }: { onPress?: () => void; children: React.ReactNode }) => <BrutalBox testID="row" onPress={onPress}><View>{children}</View></BrutalBox>;
  mockState = { step: 'offline' };
  const view = render(<SelfUpdateRow Row={Row} />);
  expect(view.queryByTestId('settings-self-update-trouble')).toBeNull();
  fireEvent.press(view.getByTestId('row'));
  expect(mockLib.checkForUpdate).toHaveBeenCalledWith(true);
  expect(view.getByTestId('settings-self-update-trouble')).toBeTruthy();
  mockState = { step: 'apk', apk };
  view.rerender(<SelfUpdateRow Row={Row} />);
  expect(view.getByTestId('settings-self-update-hint')).toHaveTextContent(/4\.5\.0/);
  fireEvent.press(view.getByTestId('row'));
  expect(mockLib.installApk).toHaveBeenCalled();
  mockState = { step: 'restart' };
  view.rerender(<SelfUpdateRow Row={Row} />);
  fireEvent.press(view.getByTestId('row'));
  expect(mockLib.restartToUpdate).toHaveBeenCalled();
});
