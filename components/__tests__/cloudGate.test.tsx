// The web gate's guest mode: a first visit goes straight to the app, a later one meets the welcome screen, a screen of the app can
// open the how-to video and the sign-in, and a guest who signs in keeps the cards. Mock pattern: lib/cloud/__tests__/sync.test.ts.
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import CloudGate, { SLOW_LOAD_MS } from '@/components/cloud/CloudGate';
import HowtoIntro from '@/components/cloud/HowtoIntro';
import { VISITED_KEY, requestCloudSignIn, requestGate, resetGuestStateForTests, useIsCloudGuest } from '@/lib/cloud/guest';
import * as howto from '@/lib/cloud/howto';
import { SESSION_KEY, loadSession } from '@/lib/cloud/session';
import { makeFlush } from '@/test-utils/flush';
import { GUEST_SAVE_INTERVAL_MS, GUEST_SAVE_KEY } from '@/lib/cloud/guestSave';
import { UI_LANG_KEY, rememberedLanguage, setLanguage } from '@/lib/i18n';
import en from '@/lib/i18n/en';
import hu from '@/lib/i18n/hu';

const mockLogin = jest.fn();
const mockGetProgress = jest.fn();
const mockPutProgress = jest.fn();
jest.mock('@/lib/cloud/api', () => ({
  login: (...args: unknown[]) => mockLogin(...args),
  getProgress: (...args: unknown[]) => mockGetProgress(...args),
  putProgress: (...args: unknown[]) => mockPutProgress(...args),
}));

const mockRestore = jest.fn();
const mockSnapshotKey = jest.fn();
const mockStartSync = jest.fn();
const mockExportPayload = jest.fn();
jest.mock('@/lib/cloud/sync', () => ({
  restoreFromCloud: (...args: unknown[]) => mockRestore(...args),
  snapshotKey: () => mockSnapshotKey(),
  startSync: (...args: unknown[]) => mockStartSync(...args),
  exportCloudPayload: () => mockExportPayload(),
}));

const mockPrefetch = jest.fn();
jest.mock('@/lib/games/content/webPacks', () => ({ prefetchContentPacks: () => mockPrefetch() }));

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));

jest.setTimeout(30000);

const flush = makeFlush(8);

function memoryStorage(entries: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(entries));
  const store = {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
  return store;
}

const reload = jest.fn();

// A cloud payload whose web store is the given object.
const payloadOf = (store: object) => JSON.stringify({ v: 1, store: JSON.stringify(store), resume: {} });

const gate = () =>
  render(
    <CloudGate>
      <Text testID="app">app</Text>
    </CloudGate>,
  );

async function signInAs(name: string, pin: string) {
  fireEvent.changeText(screen.getByTestId('cloud-login-name'), name);
  fireEvent.changeText(screen.getByTestId('cloud-login-pin'), pin);
  await act(async () => {
    fireEvent.press(screen.getByTestId('cloud-login-submit'));
  });
  await flush();
}

beforeEach(() => {
  [mockLogin, mockGetProgress, mockPutProgress, mockRestore, mockSnapshotKey, mockStartSync, mockExportPayload, reload, mockPrefetch].forEach((m) => m.mockReset());
  mockPrefetch.mockResolvedValue(undefined);
  mockStartSync.mockReturnValue(jest.fn());
  mockRestore.mockResolvedValue(undefined);
  mockSnapshotKey.mockResolvedValue('snap');
  mockPutProgress.mockResolvedValue({ ok: true, data: { updatedAt: 'now', rev: 8 } });
  Object.defineProperty(globalThis, 'location', { value: { reload }, configurable: true, writable: true });
});

afterEach(() => {
  delete (globalThis as any).localStorage;
  delete (globalThis as any).location;
  resetGuestStateForTests();
});

describe('CloudGate: the lesson packs', () => {
  it('decides nothing until the packs are in: no app, no welcome, the visit not yet remembered', async () => {
    const store = memoryStorage();
    let done: () => void = () => {};
    mockPrefetch.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    gate();
    await flush();
    expect(screen.queryByTestId('app')).toBeNull();
    expect(screen.getByTestId('cloud-notice')).toBeTruthy();
    expect(store.map.has(VISITED_KEY)).toBe(false);

    await act(async () => done());
    await flush();
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(store.map.has(VISITED_KEY)).toBe(true);
  });

  it('a load that never answers gets the cat and a reload button, and still goes on if it arrives', async () => {
    memoryStorage();
    let done: () => void = () => {};
    mockPrefetch.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    jest.useFakeTimers();
    try {
      gate();
      await act(async () => jest.advanceTimersByTime(SLOW_LOAD_MS - 1));
      expect(screen.queryByTestId('cloud-retry')).toBeNull();
      await act(async () => jest.advanceTimersByTime(1));
      expect(screen.getByTestId('cloud-trouble')).toBeTruthy();
      fireEvent.press(screen.getByTestId('cloud-retry'));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
    await act(async () => done());
    await flush();
    expect(screen.getByTestId('app')).toBeTruthy();
  });

  it('one clock for the lessons and the saved progress: a slow first part does not start the wait again', async () => {
    memoryStorage({ [SESSION_KEY]: JSON.stringify({ name: 'Anna', token: 'tok' }) });
    let done: () => void = () => {};
    mockPrefetch.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    mockGetProgress.mockReturnValue(new Promise(() => {}));
    jest.useFakeTimers();
    try {
      gate();
      await act(async () => jest.advanceTimersByTime(SLOW_LOAD_MS - 5000));
      await act(async () => done());
      await act(async () => jest.advanceTimersByTime(4000));
      expect(mockGetProgress).toHaveBeenCalledWith('tok');
      expect(screen.queryByTestId('cloud-retry')).toBeNull();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(screen.getByTestId('cloud-retry')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a failed fetch shows the lesson error; Try again fetches again and goes on', async () => {
    memoryStorage();
    mockPrefetch.mockRejectedValueOnce(new Error('offline'));
    gate();
    await flush();
    expect(screen.getByText('Could not load the lessons. Check your internet and try again.')).toBeTruthy();
    expect(screen.queryByTestId('app')).toBeNull();
    expect(screen.queryByTestId('cloud-back')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByTestId('cloud-retry'));
    });
    await flush();
    expect(mockPrefetch).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('app')).toBeTruthy();
  });
});

describe('CloudGate: the first visit', () => {
  it('opens the app at once as a guest, and remembers the visit', async () => {
    const store = memoryStorage();
    const guest = renderHook(useIsCloudGuest);
    gate();
    await flush();
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(screen.queryByTestId('howto-screen')).toBeNull();
    expect(screen.queryByTestId('cloud-welcome')).toBeNull();
    expect(guest.result.current).toBe(true);
    expect(store.map.has(VISITED_KEY)).toBe(true);
    // a guest: no restore, no sync
    expect(mockGetProgress).not.toHaveBeenCalled();
    expect(mockStartSync).not.toHaveBeenCalled();
  });

  it.each(['skip', 'the end of the video'])('the how-to video opens over the app on request, and %s closes it', async (way) => {
    memoryStorage();
    gate();
    await flush();
    act(() => void requestGate('howto'));
    expect(screen.getByTestId('howto-screen')).toBeTruthy();
    if (way === 'skip') fireEvent.press(screen.getByTestId('howto-skip'));
    else fireEvent(screen.UNSAFE_getByType('video' as never), 'ended');
    expect(screen.queryByTestId('howto-screen')).toBeNull();
    expect(screen.getByTestId('app')).toBeTruthy();
  });

  it('Sign in on the how-to screen opens the chooser', async () => {
    memoryStorage();
    gate();
    await flush();
    act(() => void requestGate('howto'));
    fireEvent.press(screen.getByTestId('howto-signin'));
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.queryByTestId('howto-screen')).toBeNull();
  });

  it('a reload goes to the returning visitor welcome screen', async () => {
    memoryStorage();
    const first = gate();
    await flush();
    first.unmount();
    gate();
    await flush();
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.queryByTestId('app')).toBeNull();
  });

  it('the save request opens the create-account form that explains name and PIN; Back closes it', async () => {
    memoryStorage();
    gate();
    await flush();
    act(() => void requestGate('create'));
    expect(screen.getByText('PIN (4 digits, you make it up)')).toBeTruthy();
    expect(screen.getByText(/Pick a name/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('cloud-login-back'));
    expect(screen.queryByTestId('cloud-login')).toBeNull();
    expect(screen.getByTestId('app')).toBeTruthy();
  });

  it('the Settings request opens the chooser, whose third button closes it (Cancel)', async () => {
    memoryStorage();
    gate();
    await flush();
    act(() => void requestCloudSignIn());
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();

    fireEvent.press(screen.getByTestId('cloud-welcome-third'));
    expect(screen.queryByTestId('cloud-welcome')).toBeNull();
    expect(screen.getByTestId('app')).toBeTruthy();
  });
});

describe('HowtoIntro', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLanguage('en');
  });

  it.each([false, true])('starts only on Play and keeps controls after a rejected play: %s', async (reject) => {
    const play = jest.fn(() => reject ? Promise.reject(new Error('blocked')) : Promise.resolve());
    const pause = jest.fn();
    const onDone = jest.fn();
    const intro = render(<HowtoIntro onDone={onDone} onSignIn={jest.fn()} onLanguage={jest.fn()} />, {
      createNodeMock: (element) => element.type === 'video' ? { play, pause } : null,
    });
    expect(play).not.toHaveBeenCalled();
    expect(screen.root.findByType('video').props.controls).toBe(false);
    fireEvent.press(screen.getByTestId('howto-play'));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    expect(screen.root.findByType('video').props.controls).toBe(true);
    expect(screen.queryByTestId('howto-play')).toBeNull();
    expect(screen.getByText(en.cloud.howtoContinue)).toBeTruthy();
    fireEvent.press(screen.getByTestId('howto-skip'));
    expect(onDone).toHaveBeenCalledTimes(1);
    intro.unmount();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('a failed video gives its place to the cat, keeps Skip, and Retry brings the video back', () => {
    const onDone = jest.fn();
    render(<HowtoIntro onDone={onDone} onSignIn={jest.fn()} onLanguage={jest.fn()} />);
    fireEvent(screen.root.findByType('video'), 'error');
    expect(screen.getByTestId('howto-failed')).toHaveTextContent(new RegExp(en.cloud.howtoFailed));
    expect(screen.root.findAllByType('video')).toHaveLength(0);
    fireEvent.press(screen.getByTestId('howto-retry'));
    expect(screen.queryByTestId('howto-failed')).toBeNull();
    expect(screen.getByTestId('howto-play')).toBeTruthy();
    fireEvent(screen.root.findByType('video'), 'error');
    fireEvent.press(screen.getByTestId('howto-skip'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('speaks the gate language: texts, video cut and subtitles', () => {
    setLanguage('es');
    const intro = render(<HowtoIntro onDone={jest.fn()} onSignIn={jest.fn()} onLanguage={jest.fn()} />);
    expect(screen.getByText('Cómo empezar con Kimacha')).toBeTruthy();
    expect(screen.root.findByType('video').props.src).toBe(`${howto.HOWTO_BASE}howto-es.mp4`);
    expect(screen.root.findAllByType('track')).toHaveLength(0);
    intro.unmount();
    setLanguage('hu');
    render(<HowtoIntro onDone={jest.fn()} onSignIn={jest.fn()} onLanguage={jest.fn()} />);
    expect(screen.getByText(hu.cloud.howtoTitle)).toBeTruthy();
    expect(screen.root.findByType('track').props.srcLang).toBe('hu');
  });

  // Kálmán's report (2026-12-25): it was not clear that this is a video.
  it('the poster says it is a video: its length and a play button over the whole picture', () => {
    render(<HowtoIntro onDone={jest.fn()} onSignIn={jest.fn()} onLanguage={jest.fn()} />);
    expect(screen.getByText('Play the video')).toBeTruthy();
    expect(screen.getByText('3:53')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('howto-play').props.style)).toMatchObject({ position: 'absolute', alignItems: 'center', justifyContent: 'center' });
  });
});

describe('CloudGate: a returning visitor without a saved sign-in', () => {
  it('meets the welcome screen first, with Sign in / Create account / Skip, and no app yet', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    gate();
    await flush();
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.getByTestId('cloud-welcome-signin')).toBeTruthy();
    expect(screen.getByTestId('cloud-welcome-create')).toBeTruthy();
    expect(screen.getByText('Skip')).toBeTruthy();
    expect(screen.queryByTestId('howto-screen')).toBeNull();
    expect(screen.queryByTestId('app')).toBeNull();
  });

  it('Skip goes on as a guest', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    gate();
    await flush();
    fireEvent.press(screen.getByTestId('cloud-welcome-third'));
    await flush();
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(screen.queryByTestId('cloud-welcome')).toBeNull();
  });

  it('Sign in and Create account open the matching form, and Back returns to the three buttons', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    gate();
    await flush();

    fireEvent.press(screen.getByTestId('cloud-welcome-signin'));
    expect(screen.getByText(/Enter the name and the PIN you created/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('cloud-login-back'));
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();

    fireEvent.press(screen.getByTestId('cloud-welcome-create'));
    expect(screen.getByText('PIN (4 digits, you make it up)')).toBeTruthy();
  });

  it('a new account gets a 4-digit PIN, and signing in still takes a longer one', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    mockLogin.mockResolvedValue({ ok: false, error: 'network' });
    gate();
    await flush();
    fireEvent.press(screen.getByTestId('cloud-welcome-create'));
    expect(screen.getByTestId('cloud-login-pin').props.maxLength).toBe(4);
    await signInAs('Kálmán', '123');
    expect(mockLogin).not.toHaveBeenCalled();
    await signInAs('Kálmán', '1234');
    expect(mockLogin).toHaveBeenLastCalledWith('Kálmán', '1234');
    fireEvent.press(screen.getByTestId('cloud-login-back'));

    fireEvent.press(screen.getByTestId('cloud-welcome-signin'));
    expect(screen.getByTestId('cloud-login-pin').props.maxLength).toBe(8);
    await signInAs('Kálmán', '12345678');
    expect(mockLogin).toHaveBeenLastCalledWith('Kálmán', '12345678');
  });

  it('the cat says an outage at sign-in, a wrong PIN stays a plain line', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    mockLogin.mockResolvedValueOnce({ ok: false, error: 'network' }).mockResolvedValueOnce({ ok: false, error: 'bad_pin' });
    gate();
    await flush();
    fireEvent.press(screen.getByTestId('cloud-welcome-signin'));
    await signInAs('Kálmán', '1234');
    expect(screen.getByTestId('cloud-login-error')).toHaveTextContent(new RegExp(en.trouble.cat));
    await signInAs('Kálmán', '4321');
    expect(screen.getByTestId('cloud-login-error')).toHaveTextContent(en.cloud.errorBadPin);
  });

  it('signing in from the welcome screen takes the usual restore path', async () => {
    memoryStorage({ [VISITED_KEY]: '1' });
    mockLogin.mockResolvedValue({ ok: true, data: { token: 'tok', displayName: 'Kálmán', created: false, payload: payloadOf({}), updatedAt: 'x', rev: 4 } });
    gate();
    await flush();
    fireEvent.press(screen.getByTestId('cloud-welcome-signin'));
    await signInAs('Kálmán', '1234');
    expect(mockRestore).toHaveBeenCalledWith(payloadOf({}));
    expect(mockStartSync).toHaveBeenCalledWith('tok', 'snap', expect.any(Function), 4);
    expect(screen.getByTestId('app')).toBeTruthy();
  });
});

describe('CloudGate: a guest who comes back', () => {
  const saved = payloadOf({ onboarding: { source: 'en', target: 'hu' } });

  it('opens the app where the guest left it: no video, no welcome screen', async () => {
    memoryStorage({ [VISITED_KEY]: '1', [GUEST_SAVE_KEY]: saved });
    const guest = renderHook(useIsCloudGuest);
    gate();
    await flush();
    expect(mockRestore).toHaveBeenCalledWith(saved);
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(screen.queryByTestId('cloud-welcome')).toBeNull();
    expect(guest.result.current).toBe(true);
  });

  it('an unreadable save is dropped, and the welcome screen comes as before', async () => {
    const store = memoryStorage({ [VISITED_KEY]: '1', [GUEST_SAVE_KEY]: 'junk' });
    mockRestore.mockRejectedValue(new Error('Not a Kimacha cloud payload'));
    gate();
    await flush();
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(store.map.has(GUEST_SAVE_KEY)).toBe(false);
  });

  it('saves the guest while the app is open, but not before the onboarding is done', async () => {
    const store = memoryStorage({ [VISITED_KEY]: '1' });
    mockExportPayload.mockResolvedValue(payloadOf({ onboarding: null }));
    gate();
    await flush();
    jest.useFakeTimers();
    try {
      fireEvent.press(screen.getByTestId('cloud-welcome-third'));
      await act(async () => { await jest.advanceTimersByTimeAsync(GUEST_SAVE_INTERVAL_MS); });
      expect(store.map.has(GUEST_SAVE_KEY)).toBe(false);
      mockExportPayload.mockResolvedValue(saved);
      await act(async () => { await jest.advanceTimersByTimeAsync(GUEST_SAVE_INTERVAL_MS); });
      expect(store.map.get(GUEST_SAVE_KEY)).toBe(saved);
    } finally {
      jest.useRealTimers();
    }
  });

  it('creating an account clears the save on this browser', async () => {
    const store = memoryStorage({ [VISITED_KEY]: '1', [GUEST_SAVE_KEY]: saved });
    mockLogin.mockResolvedValue({ ok: true, data: { token: 'tok', displayName: 'Anna', created: true, payload: null, updatedAt: null, rev: 0 } });
    gate();
    await flush();
    act(() => void requestGate('create'));
    await signInAs('Anna', '1234');
    expect(mockStartSync).toHaveBeenCalledWith('tok', null, expect.any(Function), 0);
    expect(store.map.has(GUEST_SAVE_KEY)).toBe(false);
  });
});

describe('CloudGate: a saved session', () => {
  it('restores as before: no welcome, no guest offer', async () => {
    memoryStorage({ [SESSION_KEY]: JSON.stringify({ name: 'Kálmán', token: 'tok' }) });
    mockGetProgress.mockResolvedValue({ ok: true, data: { payload: null, updatedAt: null, rev: 2 } });
    gate();
    await flush();
    expect(mockGetProgress).toHaveBeenCalledWith('tok');
    expect(screen.queryByTestId('howto-screen')).toBeNull();
    expect(mockStartSync).toHaveBeenCalledWith('tok', 'snap', expect.any(Function), 2);
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(screen.queryByTestId('cloud-welcome')).toBeNull();
    // no guest: a request has nobody to answer it
    expect(requestGate('create')).toBe(false);
  });

  it('a dead token lands on the welcome screen', async () => {
    memoryStorage({ [SESSION_KEY]: JSON.stringify({ name: 'Kálmán', token: 'dead' }) });
    mockGetProgress.mockResolvedValue({ ok: false, error: 'bad_token' });
    gate();
    await flush();
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.queryByTestId('howto-screen')).toBeNull();
  });
});

describe('CloudGate: a guest signs in', () => {
  async function toCreateForm() {
    gate();
    await flush();
    act(() => void requestGate('create'));
  }

  it('a new account takes the guest progress over: the sync starts from nothing, no reload, the app stays', async () => {
    const store = memoryStorage();
    mockLogin.mockResolvedValue({ ok: true, data: { token: 'tok', displayName: 'Kálmán', created: true, payload: null, updatedAt: null, rev: 0 } });
    await toCreateForm();
    await signInAs('Kálmán', '1234');

    expect(JSON.parse(store.map.get(SESSION_KEY)!)).toEqual({ name: 'Kálmán', token: 'tok' });
    expect(mockStartSync).toHaveBeenCalledWith('tok', null, expect.any(Function), 0);
    expect(mockPutProgress).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByTestId('app')).toBeTruthy();
    expect(screen.queryByTestId('cloud-login')).toBeNull();
    expect(loadSession()).toEqual({ name: 'Kálmán', token: 'tok' });
  });

  it('an old account with progress is the merge base: its own fields stay, the guest cards melt in, then the page restarts', async () => {
    memoryStorage();
    const account = payloadOf({
      level: 'account-level',
      streak: { longest_count: 9 },
      pcicCards: [['a', { lastReview: '2026-01-01' }]],
    });
    const guest = payloadOf({
      level: 'guest-default',
      streak: { longest_count: 1 },
      pcicCards: [['b', { lastReview: '2026-02-01' }]],
    });
    mockLogin.mockResolvedValue({ ok: true, data: { token: 'tok', displayName: 'Kálmán', created: false, payload: account, updatedAt: 'x', rev: 7 } });
    mockExportPayload.mockResolvedValue(guest);
    await toCreateForm();
    await signInAs('Kálmán', '1234');

    expect(mockPutProgress).toHaveBeenCalledTimes(1);
    const [token, sent, keepalive, baseRev] = mockPutProgress.mock.calls[0];
    expect([token, keepalive, baseRev]).toEqual(['tok', false, 7]);
    const merged = JSON.parse(JSON.parse(sent).store);
    expect(merged.level).toBe('account-level');
    expect(merged.streak).toEqual({ longest_count: 9 });
    expect(merged.pcicCards.map(([id]: [string]) => id).sort()).toEqual(['en-es|a', 'en-es|b']);
    expect(loadSession()).toEqual({ name: 'Kálmán', token: 'tok' });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(mockStartSync).not.toHaveBeenCalled();
  });

  it('restarts onto the account even when the merged upload fails', async () => {
    memoryStorage();
    mockLogin.mockResolvedValue({ ok: true, data: { token: 'tok', displayName: 'Kálmán', created: false, payload: payloadOf({}), updatedAt: 'x', rev: 7 } });
    mockExportPayload.mockRejectedValue(new Error('export failed'));
    await toCreateForm();
    await signInAs('Kálmán', '1234');

    expect(mockPutProgress).not.toHaveBeenCalled();
    expect(loadSession()).toEqual({ name: 'Kálmán', token: 'tok' });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('CloudGate: the remembered language', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLanguage('en');
  });

  // Kálmán's report (2026-12-25): a Hungarian browser met an English welcome screen, because the last pair tried was English to Spanish.
  it.each([
    ['hu-HU', 'en', hu],
    ['hu-HU', null, hu],
    ['en-US', 'hu', hu],
    ['fr-FR', 'hu', hu],
    ['en-US', null, en],
  ])('browser %s, remembered %s: the welcome screen picks the right language', async (browser, remembered, strings) => {
    jest.spyOn(howto, 'browserLanguage').mockReturnValue(browser);
    memoryStorage({ [VISITED_KEY]: '1', ...(remembered ? { [UI_LANG_KEY]: remembered } : {}) });
    gate();
    await flush();
    expect(screen.getByText(strings.cloud.welcomeTitle)).toBeTruthy();
    expect(screen.getByText(strings.cloud.welcomeSkip)).toBeTruthy();
  });

  it('the welcome screen speaks the language of the last visit', async () => {
    memoryStorage({ [VISITED_KEY]: '1', [UI_LANG_KEY]: 'hu' });
    gate();
    await flush();
    expect(screen.getByTestId('cloud-welcome')).toBeTruthy();
    expect(screen.getByText(hu.cloud.welcomeTitle)).toBeTruthy();
  });

  it('an English browser: a tap on Magyar turns the intro and the welcome screen Hungarian, and the next visit keeps it', async () => {
    jest.spyOn(howto, 'browserLanguage').mockReturnValue('en-US');
    memoryStorage();
    const first = gate();
    await flush();
    act(() => void requestGate('howto'));
    expect(screen.getByText(en.cloud.howtoTitle)).toBeTruthy();
    fireEvent.press(screen.getByTestId('gate-lang-hu'));
    expect(screen.getByText(hu.cloud.howtoTitle)).toBeTruthy();
    fireEvent.press(screen.getByTestId('howto-signin'));
    expect(screen.getByText(hu.cloud.welcomeTitle)).toBeTruthy();
    first.unmount();

    setLanguage('en'); // an English pair used in between does not undo the pick
    gate();
    await flush();
    expect(screen.getByText(hu.cloud.welcomeTitle)).toBeTruthy();
  });

  it('the loading text is already in the browser language while the packs load', async () => {
    jest.spyOn(howto, 'browserLanguage').mockReturnValue('hu-HU');
    memoryStorage();
    mockPrefetch.mockReturnValue(new Promise<void>(() => {}));
    gate();
    await flush();
    expect(screen.getByText(hu.cloud.loading)).toBeTruthy();
  });

  it('a stored code that is not a UI language leaves English', async () => {
    memoryStorage({ [VISITED_KEY]: '1', [UI_LANG_KEY]: 'xx' });
    gate();
    await flush();
    expect(screen.getByText(en.cloud.welcomeTitle)).toBeTruthy();
  });

  it('setLanguage remembers the code for the next visit', () => {
    const store = memoryStorage();
    setLanguage('es');
    expect(store.map.get(UI_LANG_KEY)).toBe('es');
    expect(rememberedLanguage()).toBe('es');
  });
});

describe('CloudGate: the note buttons on a wide screen', () => {
  // Kálmán's report (2026-12-10, web on a desktop): a note's button sat at the left edge, the text in the middle.
  // A stretched button with a max width starts at the left edge once the screen is wider than the cap.
  it('the capped-width button of a note is centred, not stretched from the left edge', async () => {
    memoryStorage();
    mockPrefetch.mockRejectedValueOnce(new Error('offline'));
    gate();
    await flush();

    let node: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId('cloud-retry');
    let capped: { alignSelf?: string; maxWidth?: unknown } | null = null;
    while (node && !capped) {
      const style = StyleSheet.flatten(node.props.style) as { alignSelf?: string; maxWidth?: unknown } | undefined;
      if (style?.maxWidth !== undefined) capped = style;
      node = node.parent;
    }
    expect(capped).not.toBeNull();
    // the notice column centres its children (alignItems: 'center'), so no alignSelf means centred too
    expect(capped!.alignSelf ?? 'center').toBe('center');
  });
});
