import { StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';

import { BackButton, CloseButton, TitleText } from '@/components/grammar/Themed';
import type { KTextVariant } from '@/components/KText';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';
import Colors from '@/constants/Colors';
import { brutalHeaderRowStyle } from '@/lib/brutalHeader';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';

// The header row of a screen: exit button, centred title, a spacer on the right. The glyph (← or ✕) comes
// from BackButton / CloseButton only. Two families: `page` (a page of its own, 44 px box, 22 pt title) and
// `compact` (above a round or a list, 32 px box, 17 pt title, the right side clears the corner feedback
// button). `rowStyle` / `iconStyle` / `titleVariant` / `titleColor` / `iconColor` keep the few places where a
// screen differs today. The feedback button is not mounted here: every route keeps its own ScreenFeedback.
export function ScreenHeader({
  title,
  onBack,
  testID,
  kind = 'back',
  family = 'page',
  iconColor,
  titleColor,
  titleLines,
  titleVariant,
  rowStyle,
  iconStyle,
}: {
  title: string;
  onBack: () => void;
  testID?: string;
  kind?: 'back' | 'close';
  family?: 'page' | 'compact';
  iconColor?: string;
  titleColor?: string;
  titleLines?: number;
  titleVariant?: KTextVariant;
  rowStyle?: ViewStyle;
  iconStyle?: TextStyle;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const page = family === 'page';
  const Button = kind === 'close' ? CloseButton : BackButton;
  const box = page ? styles.pageBox : styles.compactBox;
  return (
    <View style={[page ? styles.pageRow : styles.compactRow, rowStyle, brutalHeaderRowStyle(g)]}>
      <Button
        testID={testID}
        onPress={onBack}
        wrapStyle={box}
        pressStyle={page ? styles.pageBox : undefined}
        arrowStyle={[iconStyle ?? (page ? styles.pageIcon : styles.compactBox), { color: iconColor ?? colors.text }]}
      />
      <TitleText variant={titleVariant} style={[page ? styles.pageTitle : styles.compactTitle, { color: titleColor ?? colors.text }]} numberOfLines={titleLines}>
        {title}
      </TitleText>
      <View style={page ? styles.pageBox : styles.compactSpacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  pageRow: { flexDirection: 'row', alignItems: 'center', padding: 20, paddingBottom: 0 },
  pageBox: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pageIcon: { fontSize: 26, fontWeight: '700' },
  pageTitle: { flex: 1, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  compactRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  compactBox: { fontSize: 22, width: 32 },
  compactSpacer: { width: FEEDBACK_CORNER_CLEAR },
  compactTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
});
