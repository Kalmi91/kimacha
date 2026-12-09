const KEY = 'sk-ant-' + 'x'.repeat(30);

function load(opts: { key?: string; os: string; play: boolean }) {
  let mod!: typeof import('../config');
  jest.isolateModules(() => {
    if (opts.key === undefined) delete process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
    else process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY = opts.key;
    jest.doMock('react-native', () => ({ Platform: { OS: opts.os } }));
    jest.doMock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: opts.play }));
    mod = require('../config');
  });
  return mod;
}

afterEach(() => {
  delete process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
});

describe('talk config (R1)', () => {
  it('is unavailable without a key', () => {
    expect(load({ os: 'android', play: false }).talkAvailable()).toBe(false);
    expect(load({ key: '', os: 'android', play: false }).talkKey()).toBeNull();
  });
  it('is available with a key on android in a non-Play build', () => {
    const m = load({ key: KEY, os: 'android', play: false });
    expect(m.talkKey()).toBe(KEY);
    expect(m.talkAvailable()).toBe(true);
  });
  it('is unavailable on web', () => {
    expect(load({ key: KEY, os: 'web', play: false }).talkAvailable()).toBe(false);
  });
  it('is unavailable in the Play build', () => {
    expect(load({ key: KEY, os: 'android', play: true }).talkAvailable()).toBe(false);
  });
  it('defaults to the fast model', () => {
    const m = load({ key: KEY, os: 'android', play: false });
    expect(m.TALK_DEFAULT_MODEL).toBe('fast');
    expect(m.TALK_MODELS.fast).toBe('claude-haiku-5-5');
  });
});
