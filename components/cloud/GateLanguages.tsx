import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';

import { fontSize, fontWeight, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { currentLanguage } from '@/lib/i18n';
import { languages } from '@/lib/languages';

// The language row of the web gate's first screens (the how-to video, the welcome screen): the browser's language is only a guess,
// an English browser with a Hungarian reader is common.
export default function GateLanguages({ onChoose, style }: { onChoose: (code: string) => void; style?: StyleProp<ViewStyle> }) {
  const g = useGrammarColors();
  const active = currentLanguage();
  return (
    <View style={[styles.row, style]}>
      {languages.map(({ code, name }) => (
        <Pressable
          key={code}
          testID={`gate-lang-${code}`}
          accessibilityRole="button"
          accessibilityState={{ selected: code === active }}
          style={styles.item}
          onPress={() => onChoose(code)}
        >
          <Text style={[styles.label, { color: g.mu }, code === active && [styles.active, { color: g.ink }]]}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  item: { minHeight: tapTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
  label: { fontSize: fontSize.sm },
  active: { fontWeight: fontWeight.bold, textDecorationLine: 'underline' },
});
