import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { Text } from '@/components/KText';
import { SkinBackdrop } from '@/components/skins/Slots';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { getPcicTarget } from '@/data/pcic';
import { loadNews, markNewsSeen, newsText, useNews } from '@/lib/cloud/news';
import { useGrammarColors } from '@/lib/grammarColors';
import { currentLanguage, t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';

// The Community tab: the owner's news, newest first. The title is the navigator's header.
export default function NewsList() {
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
      if (items.length > 0) markNewsSeen();
    }, [items]),
  );

  const muted = [styles.note, { color: colors.textMuted }];
  const body = () => {
    if (items.length === 0) {
      if (status === 'error') {
        return (
          <View testID="news-error" style={styles.error}>
            <Text style={muted}>{s.error}</Text>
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
          <Text selectable style={[styles.text, { color: colors.text }]}>{text.body}</Text>
        </Card>
      );
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SkinBackdrop />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.textMuted }, softCaseStyle(g)]}>{s.heading}</Text>
        {body()}
      </ScrollView>
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(getPcicTarget())} currentCard="community" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.xl, gap: spacing.md },
  heading: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, fontWeight: fontWeight.bold, textTransform: 'uppercase' },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  cardBox: { padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md },
  note: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  error: { gap: spacing.md },
  retry: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  retryText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
