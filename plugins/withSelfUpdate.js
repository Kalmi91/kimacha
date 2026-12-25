// Expo config plugin: the sideload APK that updates itself (lib/selfUpdate.ts, cloud/updates.ts).
//
// On only when EXPO_PUBLIC_KIMACHA_UPDATE_KEY is set for the prebuild. Then the app takes JS updates from the Worker with
// expo-updates and may install its own next APK. Without the key (Play, CI, development) expo-updates is off and the install
// permissions are not in the manifest. Google Play does not allow an app that updates itself, so a Play build
// (-PplayStore=true) from a prebuild made with the key fails.
const { withAppBuildGradle } = require('expo/config-plugins');

const UPDATES_URL = 'https://app.kimacha.com/updates';
const PERMISSIONS = ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION'];
const MARKER = '// kimacha-self-update';

const GRADLE = `${MARKER}
if ((findProperty('playStore') ?: 'false').toString() == 'true') {
    throw new GradleException("This android/ folder was made with EXPO_PUBLIC_KIMACHA_UPDATE_KEY: it updates itself, which Google Play does not allow. Remove the variable and run expo prebuild --clean again.")
}
// Gradle does not know that the build number belongs to the embedded update: without this a second build takes over the id of the
// first, and on the phone that update belongs to the old build number, so the new app does not find its own.
tasks.configureEach {
    if (it.name ==~ /create.*UpdatesResources/) it.outputs.upToDateWhen { false }
}

`;

const addToGradle = (gradle) => (gradle.includes(MARKER) ? gradle : GRADLE + gradle);

function withSelfUpdate(config) {
  const key = process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY;
  if (!key) return { ...config, updates: { enabled: false } };
  if (!/^[\w-]{32,}$/.test(key)) throw new Error('withSelfUpdate: EXPO_PUBLIC_KIMACHA_UPDATE_KEY must be at least 32 letters, digits, - or _');

  config.updates = {
    enabled: true,
    url: `${UPDATES_URL}/js`,
    // lib/selfUpdate.ts asks; the native side only does when an update crashes, to look for a repaired one
    checkAutomatically: 'ON_ERROR_RECOVERY',
    fallbackToCacheTimeout: 0,
    requestHeaders: { 'Kimacha-Update-Key': key },
  };
  // a JS update belongs to exactly one APK
  config.runtimeVersion = String(config.android.versionCode);
  config.android.permissions = [...new Set([...(config.android.permissions ?? []), ...PERMISSIONS])];
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = addToGradle(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withSelfUpdate;
module.exports.addToGradle = addToGradle;
