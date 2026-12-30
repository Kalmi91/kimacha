import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { mariaArtFor } from '@/constants/lookArt';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// The first card of the Speak tab, the way to María's page (MariaHome: chat or call). Her portrait is the active look's own drawing; a skin without a look has
// none, and never borrows another's.

interface Props {
  /** Her last message the learner has not seen. */
  line: string | null;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export default function MariaCard({ line, onPress, style }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { skin, mode } = useSkin();
  const mx = t().mariaChat;
  return (
    <Pressable testID="speech-maria-card" accessibilityRole="button" onPress={onPress} style={style}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        {skin.look && <Image testID="speech-maria-art" source={mariaArtFor(skin.look, mode)} style={styles.art} accessible={false} />}
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]}>María</Text>
          <Text testID="speech-maria-line" numberOfLines={2} style={[styles.teaser, { color: colors.textMuted }]}>{line ?? mx.cardTeaser}</Text>
        </View>
        <View testID="speech-maria-icon" style={[styles.icon, { backgroundColor: colors.tint }]}>
          <SymbolView name={{ ios: 'message.fill', android: 'chat', web: 'chat' }} tintColor={colors.onTint} size={24} />
        </View>
      </Card>
    </Pressable>
  );
}

const ART = 88;
const ICON = 44;

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brutalCard: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  art: { width: ART, height: ART },
  text: { flex: 1, gap: spacing.xs },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  teaser: { fontSize: fontSize.sm },
  icon: { width: ICON, height: ICON, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
