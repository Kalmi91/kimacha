import { useCallback } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { Text } from '@/components/KText';
import { SkinBackdrop } from '@/components/skins/Slots';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { loadNews, markNewsSeen, newsText, useNews } from '@/lib/cloud/news';
import { useGrammarColors } from '@/lib/grammarColors';
import { currentLanguage, t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// An https address in a news text is a link (on the web it opens in a new tab); everything else stays plain text.
// The punctuation after an address is not part of it.
const HTTPS = /(https:\/\/[^\s<>"]*[^\s<>".,;:!?'()\[\]])/;

const linked = (text: string) =>
  text.split(HTTPS).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <Text key={i} accessibilityRole="link" style={styles.link} onPress={() => void Linking.openURL(part).catch(() => {})}>
        {part}
      </Text>
    ),
  );

// The News half of the Community tab: the owner's news, newest first. The title is the navigator's header.
// `hidden`: the Forum half is in front; the list stays mounted, but it does not count as read.
export default function NewsList({ hidden = false }: { hidden?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().community;
  const { status, items } = useNews();
  const lang = currentLanguage();

  useFocusEffect(
    useCallback(() => {
      void loadNews();
    }, []),
  );
  // seen once the list is in front of the reader
  useFocusEffect(
    useCallback(() => {
      if (items.length > 0 && !hidden) markNewsSeen();
    }, [items, hidden]),
  );

  const muted = [styles.note, { color: colors.textMuted }];
  const body = () => {
    if (items.length === 0) {
      if (status === 'error') {
        return (
          <View style={styles.error}>
            <TroubleCat testID="news-error" detail={s.error} />
            <Pressable testID="news-retry" accessibilityRole="button" onPress={() => void loadNews()} style={[styles.retry, { backgroundColor: colors.tint }]}>
              <Text style={[styles.retryText, { color: colors.onTint }]}>{s.retry}</Text>
            </Pressable>
          </View>
        );
      }
      if (status === 'ready') return <Text testID="news-empty" style={muted}>{s.empty}</Text>;
      return <Text testID="news-loading" style={muted}>{s.loading}</Text>;
    }
    return items.map((item) => {
      const text = newsText(item, lang);
      return (
        <Card key={item.id} testID={`news-item-${item.id}`} classicStyle={styles.card} boxStyle={styles.cardBox}>
          <Text style={[styles.note, { color: colors.textMuted }]}>
            {new Date(item.createdAt).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' })}
          </Text>
          <Text selectable style={[styles.title, { color: colors.text }]}>{text.title}</Text>
          <Text testID={`news-body-${item.id}`} selectable style={[styles.text, { color: colors.text }]}>{linked(text.body)}</Text>
        </Card>
      );
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }, hidden && styles.hidden]}>
      <SkinBackdrop />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }, softCaseStyle(g)]}>{s.heading}</Text>
        {body()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  content: { padding: spacing.xl, gap: spacing.md },
  heading: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  cardBox: { padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md },
  note: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  link: { textDecorationLine: 'underline' },
  error: { gap: spacing.md },
  retry: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  retryText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
