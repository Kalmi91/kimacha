import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/KText';
import { router } from 'expo-router';

import Colors from '@/constants/Colors';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, textOnFill, softTitleStyle } from '@/components/grammar/Brutal';
import { t } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { useLearner } from '@/lib/learner';
import { loadMissedExisting, MISTAKES_MIN_MISSES, subscribeMissedChange } from '@/lib/missedWords';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { cardsForBatches, pickMistakeSession } from '@/lib/mistakes/deck';
import type { MistakesBatch } from '@/lib/mistakes/format';

type ColorScheme = (typeof Colors)['light'];

// PCIC entry point: standalone, loads its own data too, so that
// app/(tabs)/index.tsx (785 lines) does not grow past 800 because of one state + loading.
// Only renders if there is at least one loaded "Hibáim" ("My mistakes") batch or one missed word the report lists; the PCIC's
// existing fields/buttons (BadgeRow, chips) stay untouched.
export default function MistakesEntry({ colors }: { colors: ColorScheme }) {
  const g = useGrammarColors();
  const [visible, setVisible] = useState(false);
  const [dueCount, setDueCount] = useState(0);

  // The direction comes from the learner store's state (the Learn screen refreshes it); the entry itself never
  // refreshes the store, so a Learn focus through the entry notifies nobody.
  const { target, source } = useLearner();
  const run = useRef(0);
  // fb829: the entry shows for 3 s only; once hidden it stays hidden until the next screen focus.
  const dismissed = useRef(false);

  const load = useCallback(async () => {
    const mine = ++run.current;
    const db = getDb();
    const rows = await db.getMistakeBatches();
    // Only the missed-word rows that already exist: the entry never starts the seeding (card table + answer log).
    // Counted as the report lists them (app/mistakes/index.tsx), or the entry would open an empty page.
    const live = (await loadMissedExisting(target, source)).filter((w) => w.misses >= MISTAKES_MIN_MISSES).length;
    let due = 0;
    if (rows.length > 0) {
      const batches: MistakesBatch[] = [];
      for (const row of rows) {
        try {
          batches.push(JSON.parse(row.json));
        } catch {
          // saveMistakeBatch only ever stores an already-validated payload.
        }
      }
      const cards = cardsForBatches(batches);
      const progress = await db.getMistakeCards();
      const today = localDateString();
      due = pickMistakeSession(progress, cards, await loadSrsDay(db, today), undefined, today).length;
    }
    if (mine !== run.current) return; // a newer load started: this older result must not overwrite it
    if (rows.length === 0 && live === 0) {
      setVisible(false);
      return;
    }
    setDueCount(due + live);
    if (!dismissed.current) setVisible(true);
  }, [target, source]);
  // Also after practice, after "Empty" on the report and after a language-pair change.
  const loadOnFocus = useCallback(() => {
    dismissed.current = false;
    return load();
  }, [load]);
  useFocusLoad(loadOnFocus);
  // And right after any write of the missed-words rows (a miss, a removal, Empty), on the same screen: the same cheap read.
  useEffect(() => subscribeMissedChange(() => { void load().catch((e) => console.warn('mistakes entry: reload failed', e)); }), [load]);

  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => {
      dismissed.current = true;
      setVisible(false);
    }, 3000);
    return () => clearTimeout(id);
  }, [visible]);

  if (!visible) return null;

  // on the brutalist palette a BrutalBox with `a` fill, uppercase weight-500 text.
  if (g.brutal) {
    return (
      <BrutalBox testID="mistakes-entry" fill="a" style={styles.brutalWrap} boxStyle={styles.brutalRow} onPress={() => router.push('/mistakes' as never)}>
        <Text style={[styles.brutalLabel, { color: textOnFill(g, 'a') }, softTitleStyle(g)]}>{t().mistakes.entry(dueCount)}</Text>
      </BrutalBox>
    );
  }

  return (
    <Pressable style={styles.row} onPress={() => router.push('/mistakes' as never)}>
      <Text style={[styles.label, { color: colors.tintText }]}>{t().mistakes.entry(dueCount)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  brutalWrap: { alignSelf: 'center' },
  brutalRow: { paddingVertical: 8, paddingHorizontal: 14 },
  brutalLabel: { fontSize: 13, fontWeight: '500', textTransform: 'uppercase' },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
});
