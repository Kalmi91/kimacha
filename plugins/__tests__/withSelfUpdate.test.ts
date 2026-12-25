const withSelfUpdate = require('../withSelfUpdate');

const KEY = 'EXPO_PUBLIC_KIMACHA_UPDATE_KEY';
const base = () => ({ name: 'Kimacha', slug: 'kimacha', android: { package: 'x.y', versionCode: 165, permissions: ['android.permission.INTERNET'] } });
afterEach(() => delete process.env[KEY]);

it('without the key (Play, CI) nothing updates itself and no install permission is asked for', () => {
  const config = withSelfUpdate(base());
  expect(config.updates).toEqual({ enabled: false });
  expect(config.runtimeVersion).toBeUndefined();
  expect(config.android.permissions).toEqual(['android.permission.INTERNET']);
});

it('with the key an update belongs to this build, and the key goes along with every request', () => {
  process.env[KEY] = 'k'.repeat(40);
  const config = withSelfUpdate(base());
  expect(config.runtimeVersion).toBe('165');
  expect(config.updates).toMatchObject({ enabled: true, requestHeaders: { 'Kimacha-Update-Key': 'k'.repeat(40) } });
  expect(config.android.permissions).toContain('android.permission.REQUEST_INSTALL_PACKAGES');
});

it('a short key is refused', () => {
  process.env[KEY] = 'short';
  expect(() => withSelfUpdate(base())).toThrow('32');
});

it('a Play build of such an android/ folder fails', () => {
  const gradle = withSelfUpdate.addToGradle('apply plugin: "x"\n');
  expect(gradle).toMatch(/findProperty\('playStore'\)[\s\S]*throw new GradleException/);
  expect(withSelfUpdate.addToGradle(gradle)).toBe(gradle);
});

it('every build gets an update id of its own', () => {
  expect(withSelfUpdate.addToGradle('')).toMatch(/UpdatesResources\/\) it\.outputs\.upToDateWhen \{ false \}/);
});
