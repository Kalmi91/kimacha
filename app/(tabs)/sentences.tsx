import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import SentenceLadder from '@/components/sentences/SentenceLadder';
import SentenceModes from '@/components/sentences/SentenceModes';
import Colors from '@/constants/Colors';
import { PCIC_LEVELS, type PcicLevel } from '@/data/pcic';
import { activeSourceFor, pairOf } from '@/lib/languagePair';
import { useLearner } from '@/lib/learner';
import { sentenceSetFor, type SentenceSet } from '@/lib/sentenceSet';
import { useTheme } from '@/lib/ThemeContext';
import { useScreenLoad } from '@/lib/useScreenLoad';

// The tab: a pair with its own sentences (lib/sentenceSet.ts) has the running sentences and the conversation of
// components/sentences/SentenceModes.tsx, with no level to pick (Kálmán 2026-12-30); another pair, or the Practice tab's `focus`
// words, has the ladder (components/sentences/SentenceLadder.tsx).
export default function SentencesScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { refresh, target } = useLearner();
  const { focus } = useLocalSearchParams<{ focus?: string | string[] }>();
  // undefined = not read yet, null = the ladder
  const [modes, setModes] = useState<{ set: SentenceSet; level: PcicLevel } | null | undefined>(undefined);

  const load = useCallback(async () => {
    const { target: learning } = await refresh(['direction']);
    const set = focus ? null : sentenceSetFor(learning, activeSourceFor(learning));
    const own = await refresh(['level', 'hasLevel']);
    setModes(set && { set, level: own.hasLevel ? own.level : PCIC_LEVELS[0] });
  }, [focus, refresh]);
  useScreenLoad(load, { hasData: modes !== undefined });

  if (modes === undefined) {
    return (
      <View testID="sentences-screen" style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }
  if (modes === null) return <SentenceLadder />;
  return <SentenceModes key={`${pairOf(target)} ${modes.level}`} set={modes.set} level={modes.level} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  centered: { justifyContent: 'center' },
});
