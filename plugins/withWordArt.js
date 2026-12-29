// Expo config plugin: the looks' own word pictures (data/wordArtLooks.android.ts) as plain files in the APK's assets folder,
// word-art/<look>/<key>.webp. A picture that the bundle requires becomes a drawable resource instead, and Android's build stops
// at some tens of thousands of those. Rooftop-night's set stays in the bundle: one set is far below that.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const LOOKS = ['line', 'sweet', 'radio', 'race', 'folk'];

/** Copies the pictures without their numbered folders (those exist for Metro only). Returns how many. */
function copyWordArt(root, assetsDir) {
  const out = path.join(assetsDir, 'word-art');
  fs.rmSync(out, { recursive: true, force: true });
  let count = 0;
  for (const look of LOOKS) {
    const from = path.join(root, 'assets', 'word-art', look);
    fs.mkdirSync(path.join(out, look), { recursive: true });
    for (const file of fs.readdirSync(from, { recursive: true }).filter((f) => f.endsWith('.webp'))) {
      fs.copyFileSync(path.join(from, file), path.join(out, look, path.basename(file)), fs.constants.COPYFILE_EXCL);
      count++;
    }
  }
  return count;
}

const withWordArt = (config) =>
  withDangerousMod(config, ['android', (cfg) => {
    copyWordArt(cfg.modRequest.projectRoot, path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'assets'));
    return cfg;
  }]);

module.exports = withWordArt;
module.exports.copyWordArt = copyWordArt;
module.exports.LOOKS = LOOKS;
