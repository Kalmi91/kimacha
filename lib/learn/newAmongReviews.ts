import type { DB } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';

// Kálmán 2026-12-18: "New words among the reviews" switch (one new word after every REVIEWS_BEFORE_NEW reviews).
// Kept in the resume store (no schema column); a missing value reads as on, only an explicit false turns it off.
export const NEW_AMONG_REVIEWS_KEY = 'new-among-reviews';

export async function loadNewAmongReviews(db: DB): Promise<boolean> {
  return (await loadResumeValue(db, NEW_AMONG_REVIEWS_KEY)) !== false;
}

export async function saveNewAmongReviews(db: DB, v: boolean): Promise<boolean> {
  return saveResumeValue(db, NEW_AMONG_REVIEWS_KEY, v);
}
