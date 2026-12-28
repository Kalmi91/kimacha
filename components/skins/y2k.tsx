import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import type { SkinDecor } from '@/components/skins/types';
import { bestOn } from '@/constants/Skins';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';

// Y2K: a rotated (+8°) "new word / palabra nueva" sticker in the card's top right
// corner, star icons around the card and in the header.

const STICKER_FALLBACK = '#FF9BD2';

function Star({ style, size }: { style: object; size: number }) {
  const g = useGrammarColors();
  return (
    <View testID="decor-y2k-star" pointerEvents="none" style={[styles.star, style]}>
      <Text style={{ color: g.extra.star ?? g.ink, fontSize: size }}>✦</Text>
    </View>
  );
}

function Y2kCardFrame({ children }: { children: ReactNode }) {
  const g = useGrammarColors();
  const sticker = g.extra.sticker ?? STICKER_FALLBACK;
  return (
    <View testID="skin-y2k-frame">
      {children}
      <View
        testID="decor-y2k-sticker"
        pointerEvents="none"
        style={[styles.sticker, { backgroundColor: sticker, borderColor: g.ink }]}
      >
        <Text numberOfLines={1} style={[styles.stickerText, { color: bestOn(sticker, [g.ink, g.onInk]) }]}>
          {t().settings.themes.newWord}
        </Text>
      </View>
      <Star size={14} style={{ left: 10, top: 8 }} />
      <Star size={10} style={{ right: 12, bottom: 10 }} />
      <Star size={18} style={{ left: 14, bottom: 8 }} />
    </View>
  );
}

function Y2kHeader({ children }: { children: ReactNode }) {
  return (
    <View>
      <View style={styles.headRow}>
        <Star size={14} style={styles.inline} />
        <Star size={10} style={styles.inline} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  star: { position: 'absolute' },
  inline: { position: 'relative' },
  sticker: {
    position: 'absolute',
    top: 8,
    right: 8,
    borderWidth: 2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    transform: [{ rotate: '8deg' }],
  },
  stickerText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 6 },
});

export const y2kDecor: SkinDecor = {
  CardFrame: Y2kCardFrame,
  HeaderOrnament: Y2kHeader,
};
