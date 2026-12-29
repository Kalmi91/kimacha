// Android twin of wordArtLooks.ts (Metro picks it on Android): the same keys, but each picture is a file in the APK's assets folder
// instead of a module in the bundle. Every bundled picture becomes a drawable resource, and at 40,551 of them the APK no longer
// builds ("Class too large: R$drawable"). plugins/withWordArt.js copies the files there at prebuild, so new pictures reach a phone
// only with a new APK: a JS update cannot carry them (they count in the fingerprint of scripts/app-update.mjs). A changed drawing can:
// data/wordArtNewer.ts.
import type { WORD_ART_LOOKS as BUNDLED } from './wordArtLooks';
import keys from './wordArtKeys.json';
import { WORD_ART_NEWER } from './wordArtNewer';

type Looks = typeof BUNDLED;
type Look = keyof Looks;

const WIDTH = 696;
const HEIGHT = 360;
const packed: { all: string; missing: Record<Look, string> } = keys;

function build(look: Look): Looks[Look] {
  const out: Looks[Look] = {};
  const none = new Set(packed.missing[look].split(' '));
  for (const key of packed.all.split(' ')) {
    if (!none.has(key)) out[key] = { source: { uri: `asset:/word-art/${look}/${key}.webp`, width: WIDTH, height: HEIGHT } };
  }
  return Object.assign(out, WORD_ART_NEWER[look]);
}

// a look's list is built when the look first asks for a picture
const built: Partial<Looks> = {};
const own = (look: Look) => (built[look] ??= build(look));

export const WORD_ART_LOOKS: Looks = {
  get line() { return own('line'); },
  get sweet() { return own('sweet'); },
  get radio() { return own('radio'); },
  get race() { return own('race'); },
  get folk() { return own('folk'); },
};
