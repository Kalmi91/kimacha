import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// One recording of the Listening screen: a tap plays or pauses it. `action` stands at its end (the download of an audiobook part).
export default function TrackRow({ testID, title, detail, current, sounding, playable = true, onPress, action }: {
  testID: string;
  title: string;
  detail: string;
  current: boolean;
  sounding: boolean;
  /** false: it has to be downloaded first. */
  playable?: boolean;
  onPress: () => void;
  action?: ReactNode;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().speechTab;
  const ink = playable ? colors.text : colors.textMuted;
  return (
    <View style={[styles.row, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: current ? colors.tint : colors.border }, current && styles.current]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${sounding ? s.pause : s.play}: ${title}`}
        accessibilityState={{ selected: current, disabled: !playable }}
        disabled={!playable}
        onPress={onPress}
        style={styles.main}
      >
        {playable && (
          <LineIcon
            name={sounding ? { ios: 'pause.fill', android: 'pause', web: 'pause' } : { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' }}
            color={ink}
            size={24}
          />
        )}
        <View style={[styles.text, action === undefined && styles.beside]}>
          <Text style={[styles.title, action === undefined && styles.grow, { color: ink }]}>{title}</Text>
          {detail !== '' && <Text style={[styles.detail, { color: colors.textMuted }]}>{detail}</Text>}
        </View>
      </Pressable>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, borderWidth: 1, marginTop: spacing.sm },
  current: { borderWidth: 2 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: tapTarget, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  text: { flex: 1 },
  // without an action there is room for both on one line
  beside: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  title: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  detail: { fontSize: fontSize.sm },
});
