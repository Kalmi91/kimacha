// When logError() hands the log to the crash reports (lib/crashReport.ts).
jest.mock('../appLog', () => ({ appLog: {
  append: jest.fn(), lastExitTimestamp: jest.fn(), recordExits: jest.fn(),
} }));
jest.mock('../../modules/app-diagnostics', () => ({ getProcessExitReasons: jest.fn() }));
jest.mock('../crashReport', () => ({ sendCrashReports: jest.fn() }));

import { appLog } from '../appLog';
import { logError } from '../appDiagnostics';
import { sendCrashReports } from '../crashReport';

beforeEach(() => jest.clearAllMocks());

it.each(['render-error', 'js-error', 'unhandled-rejection'] as const)('sends right away after a %s is logged', event => {
  logError(event, new Error('Failure'));
  expect(sendCrashReports).toHaveBeenCalledTimes(1);
  expect((appLog.append as jest.Mock).mock.invocationCallOrder[0])
    .toBeLessThan((sendCrashReports as jest.Mock).mock.invocationCallOrder[0]);
});

it('leaves a js-fatal for the next start: the process is ending', () => {
  logError('js-fatal', new Error('Failure'));
  expect(appLog.append).toHaveBeenCalledTimes(1);
  expect(sendCrashReports).not.toHaveBeenCalled();
});
