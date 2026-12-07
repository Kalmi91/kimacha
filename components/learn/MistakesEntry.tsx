import { useCallback, useState } from 'react';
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
import { loadMissedFor } from '@/lib/missedWords';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { cardsForBatches, pickMistakeSession } from '@/lib/mistakes/deck';
import type { MistakesBatch } from '@/lib/mistakes/format';

type ColorScheme = (typeof Colors)['light'];

// PCIC entry point: standalone, loads its own data too, so that
// app/(tabs)/index.tsx (785 lines) does not grow past 800 because of one state + loading.
// Only renders if there is at least one loaded "Hibáim" ("My mistakes") batch or one live missed word; the PCIC's
// existing fields/buttons (BadgeRow, chips) stay untouched.
export default function MistakesEntry({ colors }: { colors: ColorScheme }) {
  const g = useGrammarColors();
  const [visible, setVisible] = useState(false);
  const [dueCount, setDueCount] = useState(0);

  const { refresh } = useLearner();

  const load = useCallback(async () => {
    const db = getDb();
    const rows = await db.getMistakeBatches();
    const { target, source } = await refresh(['direction']);
    const live = (await loadMissedFor(target, source)).length;
    if (rows.length === 0 && live === 0) {
      setVisible(false);
      return;
    }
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
    setDueCount(due + live);
    setVisible(true);
  }, [refresh]);

  // Also after practice, after "Empty" on the report and after a language-pair change.
  useFocusLoad(load);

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
      <Text style={[styles.label, { color: colors.tint }]}>{t().mistakes.entry(dueCount)}</Text>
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
