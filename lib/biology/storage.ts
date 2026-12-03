// Persistence of the Biología deck, in the existing game_progress table (the same pattern the grammar course uses):
// one row per word (itemId = word id, state 'ladder' | 'review', data = {step, card?}) plus one switch row.
// Nothing here loads the word JSON.

import { getDb } from '@/lib/database';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { sm2NewCard, sm2Review, type Sm2Card, type Sm2Grade } from '@/lib/sm2';
import type { BioEffect } from './ladder';
import type { BioProgress, BioStep } from './types';

export const BIOLOGY_GAME_ID = 'biologia';
// The deck is always Hungarian and Spanish: its rows sit under this fixed pair key, whatever learning pair is active.
export const BIOLOGY_PAIR = 'hu-es';
const SWITCH_ITEM = '__switch';

export async function getBiologyEnabled(): Promise<boolean> {
  const rows = await getDb().getGameProgressFor(BIOLOGY_PAIR, BIOLOGY_GAME_ID);
  return rows.some((r) => r.itemId === SWITCH_ITEM && r.state === 'on');
}

export async function setBiologyEnabled(on: boolean): Promise<void> {
  await getDb().setGameProgressFor(BIOLOGY_PAIR, BIOLOGY_GAME_ID, SWITCH_ITEM, on ? 'on' : 'off');
}

function isStep(v: unknown): v is BioStep {
  return v === 1 || v === 2 || v === 3;
}

export async function loadBiologyProgress(): Promise<Map<string, BioProgress>> {
  const rows = await getDb().getGameProgressFor(BIOLOGY_PAIR, BIOLOGY_GAME_ID);
  const out = new Map<string, BioProgress>();
  for (const r of rows) {
    if (r.itemId === SWITCH_ITEM) continue;
    const data = (r.data ?? {}) as { step?: unknown; card?: Sm2Card };
    out.set(r.itemId, { id: r.itemId, step: isStep(data.step) ? data.step : 1, card: data.card });
  }
  return out;
}

async function save(p: BioProgress): Promise<void> {
  await getDb().setGameProgressFor(BIOLOGY_PAIR, BIOLOGY_GAME_ID, p.id, p.card ? 'review' : 'ladder', { step: p.step, card: p.card });
}

/** Writes what an answer changed (rung reached, first review card, SM-2 grade) and returns the updated progress. */
export async function applyBiologyEffect(
  effect: BioEffect,
  progress: Map<string, BioProgress>,
  calendarDay: string
): Promise<void> {
  if (effect.kind === 'none') return;
  const srsDay = await loadSrsDay(getDb(), calendarDay);
  if (effect.kind === 'advance') {
    const next: BioProgress = { id: effect.id, step: effect.step };
    progress.set(effect.id, next);
    await save(next);
    return;
  }
  const grade: Sm2Grade = effect.kind === 'graduate' ? 'good' : effect.grade;
  const card = progress.get(effect.id)?.card ?? sm2NewCard(effect.id);
  const next: BioProgress = { id: effect.id, step: 3, card: sm2Review(card, grade, srsDay, calendarDay) };
  progress.set(effect.id, next);
  await save(next);
}
