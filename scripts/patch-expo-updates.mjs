// expo-updates 56.0.28 cannot run an app with thousands of assets on Android (measured on the emulator, 2026-12-25):
//   - it keeps the whole manifest in one SQLite row. Ours lists 9,782 assets, 2.3 MB, and Android reads at most 2 MB of a row:
//     "Row too big to fit into CursorWindow", so a downloaded update never started. The assets have their own table, so the row is
//     stored without the list; nothing reads the list back from there.
//   - every finished asset sends the state, with the whole manifest in it, to JS. Now only every percent does.
//   - every start writes a log line for every asset, each with its own opening of the log file. The file grows by
//     megabytes with every start. Those lines are gone.
// Runs as postinstall. The package is pinned to VERSION in package.json, and the install stops (exit 1) when another version is
// installed or the code to patch is gone: check whether expo-updates copes by itself by then.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION = '56.0.28';
const packageDir = fileURLToPath(new URL('../node_modules/expo-updates/', import.meta.url));
const sources = `${packageDir}android/src/main/java/expo/modules/updates/`;
const MARK = 'kimacha: many assets';

const fail = (message) => {
  console.error(`patch-expo-updates: ${message}`);
  process.exit(1);
};

// file: [what to find, what to put there]; each must be there exactly once
const edits = {
  'manifest/EmbeddedUpdate.kt': [['this@EmbeddedUpdate.manifest.getRawJson()', `withoutAssets(this@EmbeddedUpdate.manifest.getRawJson()) /* ${MARK} */`]],
  'manifest/ExpoUpdatesUpdate.kt': [['this@ExpoUpdatesUpdate.manifest.getRawJson()', `withoutAssets(this@ExpoUpdatesUpdate.manifest.getRawJson()) /* ${MARK} */`]],
  'manifest/Update.kt': [
    [
      '  val isDevelopmentMode: Boolean\n}\n',
      `  val isDevelopmentMode: Boolean
}

// ${MARK}: what goes into the row of the update
internal fun withoutAssets(manifest: org.json.JSONObject) =
  org.json.JSONObject(manifest, manifest.keys().asSequence().filter { it != "assets" }.toList().toTypedArray())
`,
    ],
  ],
  'loader/Loader.kt': [
    [
      '  private fun notifyAssetLoadProgress() {\n',
      `  // ${MARK}: the progress JS was told last
  @Volatile private var notifiedProgress = 0.0

  private fun notifyAssetLoadProgress() {
`,
    ],
    ['      assetLoadProgressBlock?.invoke(progress)\n', '      if (progress < 1.0 && progress - notifiedProgress < 0.01) return\n      notifiedProgress = progress\n      assetLoadProgressBlock?.invoke(progress)\n'],
    ['    assetProgressMap = ConcurrentHashMap()\n    assetLoadProgressBlock = null\n', '    assetProgressMap = ConcurrentHashMap()\n    notifiedProgress = 0.0\n    assetLoadProgressBlock = null\n'],
  ],
  'launcher/DatabaseLauncher.kt': [
    ['            this[asset] = filename\n            logger.info("embeddedAssetFileMap: ${asset.key},${asset.type} => ${this[asset]}")\n', `            this[asset] = filename // ${MARK}: not logged one by one\n`],
    ['          this[asset] = Uri.fromFile(assetFile).toString()\n          logger.info("embeddedAssetFileMap: ${asset.key},${asset.type} => ${this[asset]}")\n', '          this[asset] = Uri.fromFile(assetFile).toString()\n'],
  ],
};

const installed = existsSync(`${packageDir}package.json`) ? JSON.parse(readFileSync(`${packageDir}package.json`, 'utf8')).version : null;
if (installed === null) {
  console.warn('patch-expo-updates: expo-updates is not installed, skipped');
} else if (installed !== VERSION) {
  fail(`expo-updates ${installed} is installed, the patch is written for ${VERSION}`);
} else {
  // all files are worked out before the first is written, so a failure leaves none half patched
  const patched = Object.entries(edits).map(([name, changes]) => {
    let text = readFileSync(sources + name, 'utf8').replace(/\r\n/g, '\n');
    if (text.includes(MARK)) return null;
    for (const [before, after] of changes) {
      if (text.split(before).length !== 2) fail(`the code to patch is not in ${name}, expo-updates changed`);
      text = text.replace(before, () => after);
    }
    return [sources + name, text];
  }).filter(Boolean);
  for (const [path, text] of patched) writeFileSync(path, text);
  console.log(patched.length ? 'patch-expo-updates: updates with thousands of assets work' : 'patch-expo-updates: already patched');
}
