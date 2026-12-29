import { Platform } from 'react-native';

import { isGrammarPaletteId, type GrammarPaletteId } from '@/constants/GrammarPalettes';
import { isSkinSelection, parseSkinMix, type SkinMix, type SkinMode, type SkinSelection } from '@/constants/Skins';
import { pcicItemsForLevel, setPcicTarget, type PcicTarget } from '@/data/pcic';
import type { DB } from '@/lib/database';
import { supportedPairs } from '@/lib/languages';
import { DEFAULT_DAILY_NEW_LIMIT, localDateString } from '@/lib/usageStats';

// Web test hooks for the automated UI-overlap test (scripts/ui-overlap.mjs).
// They only live under Platform.OS === 'web'; on native getWebTestParams() is null, nothing changes.
// Parameters of window.location.search:
//   skin=<SkinId|mix>   the chosen theme (with mix: mix=<colors>.<font>.<shape>.<decor>)
//   mode=light|dark     overrides the Settings Auto / Light / Dark
//   pal=<sub-palette>   the Neo-brutalist sub-palette (brand|electric|lime|cyan|orange|classic)
//   onboarded=1         puts onboarding into the done state with basic data (en→es, A1)
//   pair=hu-es          with onboarded=1: another interface and learned language (a pair of lib/languages.ts supportedPairs)
//   seed=practice       every A1 card learned and due today (so the Practice tab has a reading to show)
//   seed=review         the same cards, last answered days ago (so the Learn tab opens on a typing card)
//   seed=done           a later day that is finished: today's five new words are learned, the rest came earlier, all are due tomorrow
type WebTestParams = {
  skin?: SkinSelection;
  mix?: SkinMix;
  mode?: SkinMode;
  pal?: GrammarPaletteId;
  onboarded?: boolean;
  pair?: [string, string];
  seed?: 'practice' | 'review' | 'done';
};

// An invalid / unknown parameter is left out; if none is valid, null.
export function parseWebTestParams(search: string): WebTestParams | null {
  const q = new URLSearchParams(search);
  const out: WebTestParams = {};
  const skin = q.get('skin');
  if (isSkinSelection(skin)) out.skin = skin;
  const mixRaw = q.get('mix');
  if (mixRaw) {
    const [colors, font, shape, decor] = mixRaw.split('.');
    const mix = parseSkinMix(JSON.stringify({ colors, font, shape, decor }));
    if (mix) out.mix = mix;
  }
  const mode = q.get('mode');
  if (mode === 'light' || mode === 'dark') out.mode = mode;
  const pal = q.get('pal');
  if (isGrammarPaletteId(pal)) out.pal = pal;
  if (q.get('onboarded') === '1') out.onboarded = true;
  const pair = supportedPairs.find((p) => p.join('-') === q.get('pair'));
  if (pair) out.pair = pair;
  const seed = q.get('seed');
  if (seed === 'practice' || seed === 'review' || seed === 'done') out.seed = seed;
  return Object.keys(out).length > 0 ? out : null;
}

export function getWebTestParams(): WebTestParams | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return parseWebTestParams(window.location.search);
}

// Writes the parameters into the db, BEFORE the ThemeProvider mounts (check() in app/_layout.tsx).
export async function applyWebTestParams(db: DB, p: WebTestParams): Promise<void> {
  if (p.onboarded) {
    const [source, target] = p.pair ?? ['en', 'es'];
    await db.setOnboarding(source, target);
    // the seed below reads the learned language's deck
    setPcicTarget(target as PcicTarget, source);
    await db.setPcicLevel('A1');
  }
  if (p.seed) {
    const dayFromNow = (days: number) => localDateString(new Date(Date.now() + days * 86_400_000));
    const today = localDateString();
    const done = p.seed === 'done';
    const seen = p.seed === 'review' ? dayFromNow(-3) : today;
    const due = done ? dayFromNow(1) : today;
    for (const [i, item] of pcicItemsForLevel('A1').entries()) {
      const introducedAt = done && i >= DEFAULT_DAILY_NEW_LIMIT ? dayFromNow(-3) : seen;
      await db.upsertPcicCard({ itemId: item.id, state: 'review', step: 0, ease: 2.5, interval: 3, reps: 3, lapses: 0, due, lastReview: seen, introducedAt });
    }
  }
  if (p.pal) await db.setGrammarPalette(p.pal);
  if (p.mix) await db.setSkinMix(p.mix);
  if (p.skin) await db.setSkin(p.skin);
}
