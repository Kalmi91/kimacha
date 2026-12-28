import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import SentenceLadder from '@/components/sentences/SentenceLadder';
import SentenceModes from '@/components/sentences/SentenceModes';
import Colors from '@/constants/Colors';
import { PCIC_LEVELS, pcicItemsForLevel, type PcicLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { activeSourceFor, pairOf } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { GROW } from '@/lib/sentenceGrow';
import { itemsForSentenceLevel, levelsWithSentences, loadSentenceLevel, resolveSentenceLevel, saveSentenceLevel, type SentenceLevel } from '@/lib/sentenceLevel';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// The levels the growing sentence and the conversation are written for (data/sentences/grow.json, talks.json), Spanish from English.
const MODE_LEVELS: readonly SentenceLevel[] = ['A1', 'A2'];

// The tab: at A1 and A2 of Spanish from English the two modes of components/sentences/SentenceModes.tsx, else (another pair, a
// higher level, or the Practice tab's `focus` words) the ladder
// (components/sentences/SentenceLadder.tsx).
export default function SentencesScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { refresh, target } = useLearner();
  const { focus } = useLocalSearchParams<{ focus?: string | string[] }>();
  // undefined = not read yet, null = the ladder
  const [modes, setModes] = useState<{ level: PcicLevel; levels: PcicLevel[] } | null | undefined>(undefined);

  const decide = useCallback((level: SentenceLevel, levels: PcicLevel[]): boolean => {
    const written = MODE_LEVELS.includes(level) && itemsForSentenceLevel(level, PCIC_LEVELS, pcicItemsForLevel).some((i) => GROW[i.id]);
    setModes(written ? { level: level as PcicLevel, levels } : null);
    return written;
  }, []);

  const load = useCallback(async () => {
    const { target: learning } = await refresh(['direction']);
    if (focus || learning !== 'es' || activeSourceFor('es') !== 'en') {
      setModes(null);
      return;
    }
    const own = await refresh(['level', 'hasLevel']);
    const levels = levelsWithSentences(PCIC_LEVELS, pcicItemsForLevel, 'es');
    decide(resolveSentenceLevel(await loadSentenceLevel(getDb(), pairOf('es')), levels, own.hasLevel ? own.level : PCIC_LEVELS[0]), levels);
  }, [decide, focus, refresh]);
  useScreenLoad(load, { hasData: modes !== undefined });

  const pickLevel = (level: SentenceLevel): boolean => {
    // Only Spanish from English has the modes; the ladder of another pair keeps the level for itself.
    if (focus || target !== 'es' || activeSourceFor('es') !== 'en') return false;
    return decide(level, modes?.levels ?? levelsWithSentences(PCIC_LEVELS, pcicItemsForLevel, 'es'));
  };

  if (modes === undefined) {
    return (
      <View testID="sentences-screen" style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }
  if (modes === null) return <SentenceLadder onLevel={pickLevel} />;
  return (
    <SentenceModes
      key={modes.level}
      level={modes.level}
      levels={modes.levels}
      onPickLevel={(level) => {
        if (level === modes.level) return;
        void saveSentenceLevel(getDb(), pairOf('es'), level).then(() => pickLevel(level));
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  centered: { justifyContent: 'center' },
});
