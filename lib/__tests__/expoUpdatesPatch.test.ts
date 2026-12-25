// scripts/patch-expo-updates.mjs (postinstall): without it the app builds, but on Android a downloaded update never starts, because
// the list of our thousands of assets does not fit into one database row. This test is what notices a missing patch.
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const kotlin = (name: string) => read(`node_modules/expo-updates/android/src/main/java/expo/modules/updates/${name}`);

it('both kinds of update are stored without their list of assets', () => {
  expect(kotlin('manifest/Update.kt')).toContain('internal fun withoutAssets(');
  for (const name of ['EmbeddedUpdate', 'ExpoUpdatesUpdate']) expect(kotlin(`manifest/${name}.kt`)).toContain(`withoutAssets(this@${name}.manifest.getRawJson())`);
});

it('JS hears of the progress once per percent', () => {
  expect(kotlin('loader/Loader.kt')).toContain('progress - notifiedProgress < 0.01');
  expect(kotlin('loader/Loader.kt')).toContain('    notifiedProgress = 0.0\n    assetLoadProgressBlock = null');
});

it('a start does not write a log line for every asset', () => {
  expect(kotlin('launcher/DatabaseLauncher.kt')).not.toContain('embeddedAssetFileMap: ${asset.key},${asset.type} =>');
});

it('the content of the APK starts without a list of its assets', () => {
  expect(kotlin('loader/LoaderTask.kt')).not.toContain('EmbeddedLoader(');
  expect(kotlin('launcher/DatabaseLauncher.kt')).toContain('if (launchedUpdate!!.id == embedded?.id) {');
  // the first download registers them, or every picture would be downloaded again
  expect(kotlin('loader/RemoteLoader.kt')).toContain('EmbeddedLoader(context, configuration, logger, database, updatesDirectory).load');
  // what the quick read of app.manifest expects: the id and the time first
  expect(read('node_modules/expo-updates/utils/build/createManifestForBuildAsync.js')).toMatch(/id: [\s\S]{0,60}commitTime: [\s\S]{0,60}assets: /);
});

describe('the files of the assets, as expo-asset gets them', () => {
  const uri = (native: object) => {
    let found: string | null = null;
    jest.isolateModules(() => {
      jest.doMock('expo-modules-core', () => ({ ...jest.requireActual('expo-modules-core'), requireOptionalNativeModule: () => ({ isEnabled: true, ...native }) }));
      jest.doMock('expo-constants', () => ({ __esModule: true, default: {} }));
      found = require('../../node_modules/expo-asset/build/LocalAssets').getLocalAssetUri('k1', 'png');
    });
    return found;
  };

  it('in one string', () => expect(uri({ localAssetsJson: '{"k1":"file:///a.png"}', localAssets: {} })).toBe('file:///a.png'));
  it('as an object, from the app of build 165', () => expect(uri({ localAssets: { k1: 'file:///b.png' } })).toBe('file:///b.png'));
  it('none', () => expect(uri({})).toBeNull());
});

it('npm ci runs it, on the exact version it is written for', () => {
  const pkg = JSON.parse(read('package.json'));
  expect(pkg.scripts.postinstall).toContain('scripts/patch-expo-updates.mjs');
  expect(read('scripts/patch-expo-updates.mjs')).toContain(`const VERSION = '${pkg.dependencies['expo-updates']}';`);
});
