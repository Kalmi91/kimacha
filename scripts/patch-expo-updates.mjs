// expo-updates 56.0.28 cannot run an app with thousands of assets on Android (measured on the emulator, 2026-12-25):
//   - it keeps the whole manifest in one SQLite row. Ours lists 9,782 assets, 2.3 MB, and Android reads at most 2 MB of a row:
//     "Row too big to fit into CursorWindow", so a downloaded update never started. The assets have their own table, so the row is
//     stored without the list; nothing reads the list back from there.
//   - every finished asset sends the state, with the whole manifest in it, to JS. Now only every percent does.
//   - every start writes a log line for every asset, each with its own opening of the log file. The file grows by
//     megabytes with every start. Those lines are gone.
//   - the first start after an install put every asset into the database before anything was on the screen (5 to 7 s on the emulator),
//     and began again when the app was closed meanwhile; every later start read the whole list from the APK and the database and
//     handed it to JS. Now the content of the APK starts without the list, and an update has its list ready in one file.
// Runs as postinstall. The package is pinned to VERSION in package.json, and the install stops (exit 1) when another version is
// installed or the code to patch is gone: check whether expo-updates copes by itself by then.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION = '56.0.28';
const packageDir = fileURLToPath(new URL('../node_modules/expo-updates/', import.meta.url));
const sources = `${packageDir}android/src/main/java/expo/modules/updates/`;
// a new text here makes an install that has an older version of this patch stop, instead of building the old one
const MARK = 'kimacha: many assets, 2';

const fail = (message) => {
  console.error(`patch-expo-updates: ${message}`);
  process.exit(1);
};

// file: [what to find, what to put there]; each must be there exactly once
const edits = {
  'manifest/EmbeddedUpdate.kt': [
    ['    assetList.add(bundleAssetEntity)\n', '    assetList.add(bundleAssetEntity)\n    val assets = this.assets ?: EmbeddedManifestUtils.readAssets()\n'],
    ['this@EmbeddedUpdate.manifest.getRawJson()', `withoutAssets(this@EmbeddedUpdate.manifest.getRawJson()) /* ${MARK} */`],
  ],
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
    ['      notifyAssetLoadProgress()\n    }\n\n    _progressFlow', '      // adding up the progress of all assets for each asset took longer than the work itself\n      val done = finishedAssetList.size + existingAssetList.size\n      if (done % 100 == 0 || done == assetTotal) notifyAssetLoadProgress()\n    }\n\n    _progressFlow'],
    ['    if (assetTotal > 0) {\n', '    if (assetTotal > 0 && assetLoadProgressBlock != null) {\n'],
    ['    assetProgressMap = ConcurrentHashMap()\n    assetLoadProgressBlock = null\n', '    assetProgressMap = ConcurrentHashMap()\n    notifiedProgress = 0.0\n    assetLoadProgressBlock = null\n'],
  ],
  // The APK's own content starts straight from the APK, and what an update needs is worked out once and kept in a file.
  'launcher/DatabaseLauncher.kt': [
    ['            this[asset] = filename\n            logger.info("embeddedAssetFileMap: ${asset.key},${asset.type} => ${this[asset]}")\n', '            this[asset] = filename\n'],
    ['          this[asset] = Uri.fromFile(assetFile).toString()\n          logger.info("embeddedAssetFileMap: ${asset.key},${asset.type} => ${this[asset]}")\n', '          this[asset] = Uri.fromFile(assetFile).toString()\n'],
    [
      '    launchedUpdate = getLaunchableUpdate(database)\n',
      `    // ${MARK}: the update in the APK needs no row in the database (RemoteLoader registers it before the first download)
    val embedded = EmbeddedManifestUtils.getEmbeddedUpdate(context, configuration)?.updateEntity
    val launchable = getLaunchableUpdate(database)
    launchedUpdate = if (selectionPolicy.shouldLoadNewUpdate(embedded, launchable, ManifestMetadata.getManifestFilters(database, configuration))) embedded else launchable
`,
    ],
    [
      '    // verify that we have all assets on disk\n',
      `    if (launchedUpdate!!.id == embedded?.id) {
      this.launchAssetFile = "assets://\${EmbeddedLoader.BARE_BUNDLE_FILENAME}"
      return
    }
    val assetsCache = File(updatesDirectory, "$ASSETS_CACHE\${launchedUpdate!!.id}")
    if (launchFromCache(assetsCache)) {
      return
    }

    // verify that we have all assets on disk
`,
    ],
    [
      `          this[asset] = Uri.fromFile(assetFile).toString()
        }
      }
    }
  }
`,
      `          this[asset] = Uri.fromFile(assetFile).toString()
        }
      }
    }
    val files = localAssetFiles!!
    val byKey = JSONObject()
    files.forEach { (asset, file) -> asset.key?.let { byKey.put(it, file) } }
    localAssetsJson = byKey.toString()
    localAssetFiles = mutableMapOf()
    if (assetEntities.all { it.id == launchAsset.id || it in files }) {
      saveToCache(assetsCache, files.values.filterNot { AndroidResourceAssetUtils.isAndroidResourceAsset(it) })
    }
  }

  // Three lines: the bundle, the downloaded files, and the file of every asset by its key.
  private fun launchFromCache(cache: File): Boolean {
    try {
      if (!cache.exists()) return false
      val (bundle, downloaded, assets) = cache.readText().split('\\n', limit = 3)
      val files = JSONArray(downloaded)
      if (!File(bundle).exists() || (0 until files.length()).any { !File(Uri.parse(files.getString(it)).path!!).exists() }) return false
      launchAssetFile = bundle
      localAssetsJson = assets
      localAssetFiles = mutableMapOf()
      return true
    } catch (e: Exception) {
      logger.error("Could not read the list of assets", e, UpdatesErrorCode.AssetsFailedToLoad)
      return false
    }
  }

  private fun saveToCache(cache: File, downloaded: List<String>) {
    try {
      updatesDirectory.listFiles { file -> file.name.startsWith(ASSETS_CACHE) }?.forEach { it.delete() }
      val unfinished = File(updatesDirectory, "$ASSETS_CACHE.tmp")
      unfinished.writeText("$launchAssetFile\\n\${JSONArray(downloaded)}\\n$localAssetsJson")
      unfinished.renameTo(cache)
    } catch (e: Exception) {
      logger.error("Could not keep the list of assets", e, UpdatesErrorCode.AssetsFailedToLoad)
    }
  }
`,
    ],
    ['  override val isUsingEmbeddedAssets: Boolean\n', '  override var localAssetsJson: String? = null\n    private set\n  override val isUsingEmbeddedAssets: Boolean\n'],
    ['    private val TAG = DatabaseLauncher::class.java.simpleName\n', '    private val TAG = DatabaseLauncher::class.java.simpleName\n    private const val ASSETS_CACHE = "kimacha-assets-"\n'],
    ['import org.json.JSONObject\n', 'import org.json.JSONArray\nimport org.json.JSONObject\n'],
    ['import expo.modules.updates.loader.FileDownloader\n', 'import expo.modules.updates.loader.EmbeddedLoader\nimport expo.modules.updates.loader.FileDownloader\n'],
  ],
  'launcher/Launcher.kt': [
    ['  val localAssetFiles: Map<AssetEntity, String>?\n', `  val localAssetFiles: Map<AssetEntity, String>?

  /** ${MARK}: the same as one string, which reaches JS in one piece; localAssetFiles is empty then. */
  val localAssetsJson: String?
    get() = null
`],
  ],
  'procedures/StartupProcedure.kt': [
    ['  val isUsingEmbeddedAssets: Boolean\n', `  val localAssetsJson: String? // ${MARK}\n    get() = launcher?.localAssetsJson\n  val isUsingEmbeddedAssets: Boolean\n`],
  ],
  'EnabledUpdatesController.kt': [
    ['      localAssetFiles = localAssetFiles,\n', `      localAssetFiles = localAssetFiles,\n      localAssetsJson = startupProcedure.localAssetsJson, // ${MARK}\n`],
  ],
  'IUpdatesController.kt': [
    ['    val initialContext: UpdatesStateContext\n  ) {\n', `    val initialContext: UpdatesStateContext,\n    val localAssetsJson: String? = null // ${MARK}\n  ) {\n`],
    ['      val localAssetFiles = localAssetFiles\n', '      this["localAssetsJson"] = localAssetsJson\n      val localAssetFiles = localAssetFiles\n'],
  ],
  'loader/LoaderTask.kt': [
    [
      `    if (configuration.hasEmbeddedUpdate) {
      // if the embedded update should be launched (e.g. if it's newer than any other update we have
      // in the database, which can happen if the app binary is updated), load it into the database
      // so we can launch it
      val embeddedUpdate =
        EmbeddedManifestUtils.getEmbeddedUpdate(context, configuration)!!.updateEntity
      val launchableUpdate = launcher.getLaunchableUpdate(database)
      val manifestFilters = ManifestMetadata.getManifestFilters(database, configuration)
      if (selectionPolicy.shouldLoadNewUpdate(
          embeddedUpdate,
          launchableUpdate,
          manifestFilters
        )
      ) {
        try {
          val embeddedLoader = EmbeddedLoader(context, configuration, logger, database, directory, scope)
          embeddedLoader.load { _ ->
            Loader.OnUpdateResponseLoadedResult(shouldDownloadManifestIfPresentInResponse = true)
          }
        } catch (e: CancellationException) {
          throw e
        } catch (e: Exception) {
          logger.error("Unexpected error copying embedded update", e, UpdatesErrorCode.Unknown)
        }
        launcher.launch(database)
      } else {
        launcher.launch(database)
      }
    } else {
      launcher.launch(database)
    }
  }

`,
      `    launcher.launch(database) // ${MARK}: it starts the embedded update without registering its assets
  }

`,
    ],
  ],
  // The assets of the APK are registered here, in the background, so that an update does not download them.
  'loader/RemoteLoader.kt': [
    ['  updatesDirectory: File,\n  private val launchedUpdate: UpdateEntity?,\n  private val loaderFiles', '  private val updatesDirectory: File,\n  private val launchedUpdate: UpdateEntity?,\n  private val loaderFiles'],
    [
      '    val extraHeaders = FileDownloader.getExtraHeadersForRemoteUpdateRequest(',
      `    // ${MARK}
    if (embeddedUpdate != null && database.updateDao().loadUpdateWithId(embeddedUpdate.id) == null) {
      EmbeddedLoader(context, configuration, logger, database, updatesDirectory).load { OnUpdateResponseLoadedResult(shouldDownloadManifestIfPresentInResponse = true) }
    }
    val extraHeaders = FileDownloader.getExtraHeadersForRemoteUpdateRequest(`,
    ],
  ],
  // The id and the time stand at the start of the 2.3 MB file; the list after them is read only when somebody asks for it.
  'manifest/EmbeddedManifestUtils.kt': [
    [
      '  private fun loadEmbeddedUpdate(context: Context, configuration: UpdatesConfiguration): EmbeddedUpdate =\n    try {\n',
      `  // ${MARK}
  private val HEAD = Regex("^\\\\{\\"id\\":\\"([0-9a-fA-F-]{36})\\",\\"commitTime\\":([0-9]+),\\"assets\\":")
  internal var readAssets: () -> org.json.JSONArray? = { null }

  private fun loadEmbeddedUpdate(context: Context, configuration: UpdatesConfiguration): EmbeddedUpdate =
    readHead(context)?.let { (id, commitTime) ->
      val app = context.applicationContext ?: context
      readAssets = { JSONObject(app.assets.open(MANIFEST_FILENAME).use { it.bufferedReader(Charsets.UTF_8).readText() }).optJSONArray("assets") }
      UpdateFactory.getEmbeddedUpdate(JSONObject().put("id", id).put("commitTime", commitTime.toLong()).put("isVerified", true), configuration)
    } ?: loadWholeEmbeddedUpdate(context, configuration)

  private fun readHead(context: Context): MatchResult.Destructured? =
    try {
      val start = CharArray(200)
      val length = context.assets.open(MANIFEST_FILENAME).use { it.reader(Charsets.UTF_8).read(start) }
      HEAD.find(String(start, 0, maxOf(length, 0)))?.destructured
    } catch (e: java.io.IOException) {
      null
    }

  private fun loadWholeEmbeddedUpdate(context: Context, configuration: UpdatesConfiguration): EmbeddedUpdate =
    try {
`,
    ],
  ],
  // Every start marked all assets for deletion and back. Assets can only become unused when an update goes.
  'db/Reaper.kt': [
    ['    database.updateDao().deleteUpdates(updatesToDelete)\n', `    if (updatesToDelete.isEmpty()) return // ${MARK}\n    database.updateDao().deleteUpdates(updatesToDelete)\n`],
  ],
};

// expo-asset takes the list of files from the string, and only when the first asset is asked for. An app of build 165 sends the
// list as an object still.
const assetEdits = {
  'PlatformUtils.js': [['    return ExpoUpdates?.localAssets ?? {};\n', `    // ${MARK}\n    return ExpoUpdates?.localAssetsJson ? JSON.parse(ExpoUpdates.localAssetsJson) : (ExpoUpdates?.localAssets ?? {});\n`]],
  'LocalAssets.js': [
    ['const localAssets = getLocalAssets();\n', `let localAssets; // ${MARK}\n`],
    ['    const localAssetsKey = hash;\n', '    localAssets ??= getLocalAssets();\n    const localAssetsKey = hash;\n'],
  ],
};

const installed = existsSync(`${packageDir}package.json`) ? JSON.parse(readFileSync(`${packageDir}package.json`, 'utf8')).version : null;
if (installed === null) {
  console.warn('patch-expo-updates: expo-updates is not installed, skipped');
} else if (installed !== VERSION) {
  fail(`expo-updates ${installed} is installed, the patch is written for ${VERSION}`);
} else {
  // all files are worked out before the first is written, so a failure leaves none half patched
  const files = [
    ...Object.entries(edits).map(([name, changes]) => [sources + name, changes]),
    ...Object.entries(assetEdits).map(([name, changes]) => [fileURLToPath(new URL(`../node_modules/expo-asset/build/${name}`, import.meta.url)), changes]),
  ];
  const patched = files.map(([path, changes]) => {
    let text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    if (text.includes(MARK)) return null;
    for (const [before, after] of changes) {
      if (text.split(before).length !== 2) fail(`the code to patch is not in ${path}: the package changed, or it has an older version of this patch (run npm ci)`);
      text = text.replace(before, () => after);
    }
    return [path, text];
  }).filter(Boolean);
  for (const [path, text] of patched) writeFileSync(path, text);
  console.log(patched.length ? 'patch-expo-updates: updates with thousands of assets work' : 'patch-expo-updates: already patched');
}
