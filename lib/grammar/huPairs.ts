// The Hungarian text of a match task's word pairs. The pairs stay literal {es, en} (lib/grammar/overlay.ts leaves them
// out of the overlay), so a Hungarian speaker's source column comes from the lesson's grammar-hu sidecar
// (English text -> Hungarian), read for the one lesson on screen, never the whole corpus.
import { EN_GRAMMAR_HU } from '@/lib/games/content/en.hu.index';
import { ES_GRAMMAR_HU } from '@/lib/games/content/es.hu.index';
import type { OverlayMap } from '@/lib/grammar/overlay';

/** The lesson's Hungarian sidecar (key: the pair's `en` text), or null when the course or lesson has none. */
export function huPairMap(learnedLang: string, topicId: string | undefined): OverlayMap | null {
  if (!topicId) return null;
  const sidecars = learnedLang === 'en' ? EN_GRAMMAR_HU : learnedLang === 'es' ? ES_GRAMMAR_HU : null;
  const load = sidecars && Object.prototype.hasOwnProperty.call(sidecars, topicId) ? sidecars[topicId] : null;
  if (!load) return null;
  try {
    return load();
  } catch {
    // a web content pack that is not loaded yet: no Hungarian, the task keeps its own columns
    return null;
  }
}

/** The Hungarian text of every pair of the item, or null when any pair has none (a half-Hungarian task would mix languages). */
export function huPairTexts(item: { pairs: { en: string }[] }, map: OverlayMap | null | undefined): string[] | null {
  if (!map) return null;
  const out: string[] = [];
  for (const p of item.pairs) {
    const hu = map[p.en];
    if (!hu) return null;
    out.push(hu);
  }
  return out;
}
