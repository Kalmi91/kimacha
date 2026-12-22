// The Community tab: a two-way switch between the news (the default) and the forum. The forum is mounted when first
// opened, and after that both stay mounted, so a switch sends no new news request and loses nothing typed.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Forum from '@/components/community/Forum';
import NewsList from '@/components/community/NewsList';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { getPcicTarget } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';

type Half = 'news' | 'forum';

export default function CommunityScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().community;
  const [half, setHalf] = useState<Half>('news');
  const [forumOpened, setForumOpened] = useState(false);
  const options: { id: Half; label: string }[] = [
    { id: 'news', label: s.heading },
    { id: 'forum', label: s.forum },
  ];
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View accessibilityRole="tablist" style={[styles.switch, { backgroundColor: colors.card }]}>
        {options.map((o) => {
          const on = o.id === half;
          return (
            <Pressable
              key={o.id}
              testID={`community-half-${o.id}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                setHalf(o.id);
                if (o.id === 'forum') setForumOpened(true);
              }}
              style={[styles.option, on && { backgroundColor: colors.tint }]}
            >
              <Text style={[styles.label, { color: on ? colors.onTint : colors.text }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <NewsList hidden={half !== 'news'} />
      {forumOpened ? <Forum hidden={half !== 'forum'} /> : null}
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(getPcicTarget())} currentCard={half === 'news' ? 'community' : 'community-forum'} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  switch: { alignSelf: 'center', flexDirection: 'row', marginTop: spacing.sm, padding: spacing.xs, borderRadius: radius.lg },
  option: { minWidth: 112, minHeight: tapTarget, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },
});
