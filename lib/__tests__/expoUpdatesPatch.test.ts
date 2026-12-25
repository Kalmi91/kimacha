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

it('npm ci runs it, on the exact version it is written for', () => {
  const pkg = JSON.parse(read('package.json'));
  expect(pkg.scripts.postinstall).toContain('scripts/patch-expo-updates.mjs');
  expect(read('scripts/patch-expo-updates.mjs')).toContain(`const VERSION = '${pkg.dependencies['expo-updates']}';`);
});
