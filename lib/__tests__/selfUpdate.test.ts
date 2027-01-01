// The sideload app updates itself: what it looks for, what it offers, what happens when something goes wrong.
const mockUpdates = {
  runtimeVersion: '165',
  isEmbeddedLaunch: true,
  createdAt: new Date(2026, 11, 25, 10, 30),
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(async () => ({})),
  reloadAsync: jest.fn(async () => {}),
};
const mockInstaller = { canInstall: jest.fn(), openInstallSettings: jest.fn(), install: jest.fn() };
const mockDisk = new Set<string>();
const mockFs = {
  CachesDirectoryPath: '/cache',
  exists: async (path: string) => mockDisk.has(path),
  unlink: jest.fn(async () => {}),
  mkdir: async () => {},
  getFSInfo: jest.fn(),
  hash: jest.fn(async (path: string) => `SHA-${path.replace('.tmp', '').slice(-1)}`),
  moveFile: async (_from: string, to: string) => void mockDisk.add(to),
  downloadFile: jest.fn(),
};
const mockFlags = new Set<string>();
jest.mock('@/lib/onceFlag', () => ({
  isFlagSet: (k: string) => mockFlags.has(k),
  setFlag: (k: string) => void mockFlags.add(k),
  clearFlag: (k: string) => void mockFlags.delete(k),
}));
jest.mock('expo-updates', () => mockUpdates);
jest.mock('@dr.pogodin/react-native-fs', () => mockFs);
jest.mock('@/modules/app-installer', () => ({ appInstaller: () => mockInstaller }));
jest.mock('@/lib/appBuild', () => ({ appBuildTag: () => 'v4.4.0 (165)' }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('react', () => ({ useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read() }));

const apk = { versionCode: 166, version: '4.5.0', parts: [{ bytes: 40, sha256: 'sha-0' }, { bytes: 10, sha256: 'sha-1' }] };
const dev = global as unknown as { __DEV__: boolean };
const server = (status: number, body?: unknown) => {
  global.fetch = jest.fn(async () => ({ status, ok: status === 200, json: async () => body })) as unknown as typeof fetch;
};

let lib: typeof import('../selfUpdate');
const state = () => lib.useSelfUpdate();
beforeEach(() => {
  jest.clearAllMocks();
  mockDisk.clear();
  mockFlags.clear();
  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
  mockInstaller.canInstall.mockReturnValue(true);
  mockInstaller.install.mockResolvedValue(undefined);
  mockFs.getFSInfo.mockResolvedValue({ freeSpace: 1e12 });
  mockFs.downloadFile.mockReturnValue({ promise: Promise.resolve({ statusCode: 200 }) });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY = 'key';
  dev.__DEV__ = false;
  server(404);
  jest.isolateModules(() => {
    lib = require('../selfUpdate');
  });
});
afterEach(() => {
  dev.__DEV__ = true;
  delete process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY;
  delete process.env.EXPO_PUBLIC_PLAY_STORE;
});

it('only a build with the key updates itself, and never the Play build', async () => {
  expect(lib.selfUpdateAvailable()).toBe(true);
  process.env.EXPO_PUBLIC_PLAY_STORE = '1';
  expect(lib.selfUpdateAvailable()).toBe(false);
  delete process.env.EXPO_PUBLIC_PLAY_STORE;
  delete process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY;
  expect(lib.selfUpdateAvailable()).toBe(false);
  await lib.checkForUpdate(true);
  expect(fetch).not.toHaveBeenCalled();
});

it('the version says when the running JS update was published', () => {
  expect(lib.versionLabel()).toBe('v4.4.0 (165)');
  mockUpdates.isEmbeddedLaunch = false;
  expect(lib.versionLabel()).toMatch(/^v4\.4\.0 \(165\) · .*2026/);
  mockUpdates.isEmbeddedLaunch = true;
});

it('a JS update is downloaded without a question and waits for the restart', async () => {
  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
  await lib.checkForUpdate();
  expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalled();
  expect(state()).toEqual({ step: 'restart', asked: false });
});

describe('a download that the server stops half way', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
  });
  afterEach(() => {
    jest.useRealTimers();
    mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue({});
  });

  it('goes on by itself after a pause, in the same start', async () => {
    mockUpdates.fetchUpdateAsync.mockRejectedValueOnce(new Error('assets')).mockRejectedValueOnce(new Error('assets'));
    const done = lib.checkForUpdate();
    await jest.advanceTimersByTimeAsync(11_000);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(13_000);
    await done;
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(3);
    expect(state()).toEqual({ step: 'restart', asked: false });
  });

  it('gives up after 15 tries, and at once when the updates are switched off', async () => {
    mockUpdates.fetchUpdateAsync.mockRejectedValue(new Error('assets'));
    const all = lib.checkForUpdate();
    await jest.advanceTimersByTimeAsync(15 * 12_000);
    await all;
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(15);
    expect(state().step).toBe('offline');
    lib.setAutoUpdate(false);
    const off = lib.checkForUpdate(true);
    await jest.advanceTimersByTimeAsync(0);
    expect(state().step).toBe('checking'); // asked for by hand: it goes on
    await jest.advanceTimersByTimeAsync(15 * 12_000);
    await off;
    lib.setAutoUpdate(true);
    await jest.advanceTimersByTimeAsync(0);
    lib.setAutoUpdate(false);
    await jest.advanceTimersByTimeAsync(12_000);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(32);
    expect(state().step).toBe('offline');
  });
});

it('an update that was taken back is followed too', async () => {
  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: true });
  await lib.checkForUpdate();
  expect(state().step).toBe('restart');
});

it('nothing new: the automatic check waits an hour, a tap does not', async () => {
  await lib.checkForUpdate();
  expect(state().step).toBe('latest');
  await lib.checkForUpdate();
  expect(fetch).toHaveBeenCalledTimes(1);
  await lib.checkForUpdate(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('offline: it says so, and the next check may come at once', async () => {
  server(500);
  await lib.checkForUpdate();
  expect(state().step).toBe('offline');
  server(200, { ...apk, versionCode: 165 }); // the one that runs
  await lib.checkForUpdate();
  expect(state().step).toBe('latest');
});

it('switched off, it looks only when asked, and says what it found; switched on, it looks at once', async () => {
  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
  lib.setAutoUpdate(false);
  await lib.checkForUpdate();
  expect(fetch).not.toHaveBeenCalled();
  lib.setAutoUpdate(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  jest.isolateModules(() => {
    lib = require('../selfUpdate');
  });
  lib.setAutoUpdate(false);
  await lib.checkForUpdate(true);
  expect(state()).toEqual({ step: 'restart', asked: true });
});

describe('back in an app that stayed in memory', () => {
  let now = 0;
  const away = (minutes: number, busy = false) => {
    lib.appLeft();
    now += minutes * 60_000;
    lib.appBack(() => busy);
  };
  beforeEach(async () => {
    now = 1e12;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true });
    await lib.checkForUpdate();
  });
  afterEach(() => jest.mocked(Date.now).mockRestore());

  it('a downloaded update starts after a long time away', () => {
    away(30);
    expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('the restart shows the colours of the look; a colour the phone cannot read is left out', () => {
    lib.setRestartColors('#0F172A', '#F472B6');
    away(30);
    expect(mockUpdates.reloadAsync).toHaveBeenLastCalledWith({ reloadScreenOptions: { backgroundColor: '#0F172A', spinner: { color: '#F472B6' } } });
    lib.setRestartColors('rgba(0,0,0,1)', '#F472B6');
    away(30);
    expect(mockUpdates.reloadAsync).toHaveBeenLastCalledWith({ reloadScreenOptions: undefined });
  });

  it('but not after a short one, over a lesson or a recording, or when it is switched off', () => {
    away(29);
    away(60, true);
    lib.setAutoUpdate(false);
    away(60);
    expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
  });
});

describe('a newer APK', () => {
  beforeEach(async () => {
    server(200, apk);
    await lib.checkForUpdate();
  });

  it('is only offered, then comes in pieces and is installed', async () => {
    expect(state()).toEqual({ step: 'apk', apk });
    expect(mockFs.downloadFile).not.toHaveBeenCalled();
    await lib.installApk();
    expect(mockFs.downloadFile.mock.calls.map(([o]) => [o.fromUrl, o.headers])).toEqual([0, 1].map((i) => [`https://app.kimacha.com/updates/apk/166/${i}`, { 'Kimacha-Update-Key': 'key' }]));
    expect(mockInstaller.install).toHaveBeenCalledWith(['/cache/kimacha-apk/166/0', '/cache/kimacha-apk/166/1']);
  });

  it('a broken download goes on where it stopped', async () => {
    mockFs.downloadFile.mockReturnValueOnce({ promise: Promise.resolve({ statusCode: 200 }) }).mockReturnValueOnce({ promise: Promise.reject(new Error('no network')) });
    await lib.installApk();
    expect(state().step).toBe('failed');
    await lib.installApk();
    expect(mockFs.downloadFile).toHaveBeenCalledTimes(3);
    expect(mockInstaller.install).toHaveBeenCalledTimes(1);
  });

  it('a piece with another content is not installed', async () => {
    mockFs.hash.mockResolvedValueOnce('else');
    await lib.installApk();
    expect(state().step).toBe('failed');
    expect(mockInstaller.install).not.toHaveBeenCalled();
  });

  it('asks for the permission first and goes on when it is there', async () => {
    mockInstaller.canInstall.mockReturnValue(false);
    await lib.installApk();
    expect(state().step).toBe('permission');
    expect(mockInstaller.openInstallSettings).not.toHaveBeenCalled();
    await lib.installApk();
    expect(mockInstaller.openInstallSettings).toHaveBeenCalled();
    lib.resumeInstall();
    expect(state().step).toBe('permission');
    mockInstaller.canInstall.mockReturnValue(true);
    lib.resumeInstall();
    expect(state().step).toBe('downloading');
  });

  it('says when there is no room, and "Cancel" on the system question offers it again', async () => {
    mockFs.getFSInfo.mockResolvedValueOnce({ freeSpace: 100 });
    await lib.installApk();
    expect(state().step).toBe('no-space');
    mockInstaller.install.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ERR_INSTALL_ABORTED' }));
    await lib.installApk();
    expect(state().step).toBe('apk');
  });
});
