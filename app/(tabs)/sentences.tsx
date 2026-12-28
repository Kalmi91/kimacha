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
import { levelsWithSentences, loadSentenceLevel, resolveSentenceLevel, saveSentenceLevel, type SentenceLevel } from '@/lib/sentenceLevel';
import { MODE_LEVELS, sentenceSetFor, type SentenceSet } from '@/lib/sentenceSet';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// The tab: at A1 and A2 of a pair with a sentence set (lib/sentenceSet.ts) the two modes of
// components/sentences/SentenceModes.tsx, else (another pair, a higher level, or the Practice tab's `focus` words) the ladder
// (components/sentences/SentenceLadder.tsx).
export default function SentencesScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { refresh, target } = useLearner();
  const { focus } = useLocalSearchParams<{ focus?: string | string[] }>();
  // undefined = not read yet, null = the ladder
  const [modes, setModes] = useState<{ set: SentenceSet; level: PcicLevel; levels: PcicLevel[] } | null | undefined>(undefined);

  const decide = useCallback((set: SentenceSet, level: SentenceLevel, levels: PcicLevel[]): boolean => {
    const own = MODE_LEVELS.find((l) => l === level);
    const written = own !== undefined && pcicItemsForLevel(own).some((i) => set.grow[i.id]);
    setModes(written ? { set, level: own, levels } : null);
    return written;
  }, []);

  const load = useCallback(async () => {
    const { target: learning } = await refresh(['direction']);
    const set = focus ? null : sentenceSetFor(learning, activeSourceFor(learning));
    if (!set) {
      setModes(null);
      return;
    }
    const own = await refresh(['level', 'hasLevel']);
    const levels = levelsWithSentences(PCIC_LEVELS, pcicItemsForLevel, learning);
    decide(set, resolveSentenceLevel(await loadSentenceLevel(getDb(), pairOf(learning)), levels, own.hasLevel ? own.level : PCIC_LEVELS[0]), levels);
  }, [decide, focus, refresh]);
  useScreenLoad(load, { hasData: modes !== undefined });

  const pickLevel = (level: SentenceLevel): boolean => {
    // The ladder of a pair with no sentence set keeps the level for itself.
    const set = focus ? null : sentenceSetFor(target, activeSourceFor(target));
    return set !== null && decide(set, level, modes?.levels ?? levelsWithSentences(PCIC_LEVELS, pcicItemsForLevel, target));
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
      key={`${pairOf(target)} ${modes.level}`}
      set={modes.set}
      level={modes.level}
      levels={modes.levels}
      onPickLevel={(level) => {
        if (level === modes.level) return;
        void saveSentenceLevel(getDb(), pairOf(target), level).then(() => pickLevel(level));
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  centered: { justifyContent: 'center' },
});
