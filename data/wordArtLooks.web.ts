// Web twin of wordArtLooks.ts (Metro picks it on web): the same keys, but each picture is an address on the site instead of a module in
// the bundle, which would pass Cloudflare's 25 MiB limit. The list of keys is a content pack that the web gate fetches at start
// (lib/games/content/webPacks.ts); scripts/lib/word-art-packs.mjs writes it from assets/word-art.
import { packEntry } from '@/lib/games/content/webPacks';
import type { WORD_ART_LOOKS as BUNDLED } from './wordArtLooks';

type Looks = typeof BUNDLED;
type Look = keyof Looks;

const WIDTH = 696;
const HEIGHT = 360;

function build(look: Look): Looks[Look] {
  const { v, missing } = packEntry<Partial<Record<Look, { v: string; missing: string }>>>('word-art', 'looks')[look] ?? { v: '', missing: '' };
  const out: Looks[Look] = {};
  if (!v) return out;
  const none = new Set(missing.split(' '));
  packEntry<string[]>('word-art', 'packs').forEach((keys, n) => {
    for (const key of keys.split(' ')) {
      if (key && !none.has(key)) out[key] = { source: { uri: `/word-art/${look}/${n}/${key}.webp?v=${v}`, width: WIDTH, height: HEIGHT } };
    }
  });
  return out;
}

// built on first use: the pack is not there yet when this module loads
const built: Partial<Looks> = {};
const own = (look: Look) => (built[look] ??= build(look));

export const WORD_ART_LOOKS: Looks = {
  get line() { return own('line'); },
  get sweet() { return own('sweet'); },
  get radio() { return own('radio'); },
  get race() { return own('race'); },
  get folk() { return own('folk'); },
};
