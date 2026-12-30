import { Image, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { BetaSticker } from '@/components/BetaSticker';
import { Text } from '@/components/KText';
import { Card } from '@/components/grammar/Brutal';
import { BackButton } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import Colors from '@/constants/Colors';
import { mariaArtFor } from '@/constants/lookArt';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// María's page on the Speak tab, opened from her card: her portrait and the two ways to her, the written chat and the call (beta).

interface Props {
  /** Her last message the learner has not seen. */
  line: string | null;
  onChat: () => void;
  onCall: () => void;
  onBack: () => void;
}

const CHAT: SymbolViewProps['name'] = { ios: 'message.fill', android: 'chat', web: 'chat' };
const CALL: SymbolViewProps['name'] = { ios: 'phone.fill', android: 'call', web: 'call' };

export default function MariaHome({ line, onChat, onCall, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { skin, mode } = useSkin();
  const mx = t().mariaChat;
  const way = (testID: string, icon: SymbolViewProps['name'], title: string, teaser: string, onPress: () => void, beta = false) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <View style={[styles.icon, { backgroundColor: colors.tint }]}>
          <SymbolView name={icon} tintColor={colors.onTint} size={28} />
        </View>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            {beta && <BetaSticker testID={`${testID}-beta`} />}
          </View>
          <Text numberOfLines={3} style={[styles.teaser, { color: colors.textMuted }]}>{teaser}</Text>
        </View>
      </Card>
    </Pressable>
  );
  const top = (
    <View style={styles.top}>
      <BackButton testID="maria-home-back" onPress={onBack} pressStyle={styles.back} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <Text style={[styles.name, { color: colors.text }]}>María</Text>
    </View>
  );
  return (
    <GameFrame testID="maria-home" target="es" currentCard="speech-maria-home" hideLevelCounter top={top}>
      <View style={styles.box}>
        {skin.look && <Image testID="maria-home-art" source={mariaArtFor(skin.look, mode)} style={styles.art} accessible={false} />}
        {way('speech-chat-card', CHAT, mx.chatTitle, line ?? mx.chatTeaser, onChat)}
        {way('speech-talk-card', CALL, mx.callTitle, mx.callTeaser, onCall, true)}
      </View>
    </GameFrame>
  );
}

const ART = 160;
const ICON = 52;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  back: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  name: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  art: { width: ART, height: ART, alignSelf: 'center', marginBottom: spacing.sm },
  card: { borderRadius: radius.lg, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  brutalCard: { padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  icon: { width: ICON, height: ICON, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  teaser: { fontSize: fontSize.sm },
});
