import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import WideButton from '@/components/learn/WideButton';
import Colors from '@/constants/Colors';
import { fontSize, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { drawShareCard, shareAvailable, shareCard, shareUrl, type ShareWord } from '@/lib/shareCard';
import { useTheme } from '@/lib/ThemeContext';

type Props = {
  target: Lang;
  /** Today's new words. */
  words: readonly ShareWord[];
  /** How many of them: a word without a picture-ready translation counts too. */
  learned: number;
  /** Learning days in a row. */
  days: number;
};

// On the web's done screen: today's result as a picture with Michi, to send to a friend. The picture is shown first, and it is ready by
// the time of the second tap: a phone opens its share sheet only right after a tap.
export default function ShareResult({ target, words, learned, days }: Props) {
  const { theme } = useTheme();
  const s = t().cloud;
  const [open, setOpen] = useState(false);
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState<'saved' | 'failed' | null>(null);
  const headline = days > 1 ? s.shareDays(days, target) : learned > 0 ? s.shareWords(learned, target) : null;

  useEffect(() => {
    if (!open || !headline) return;
    let live = true;
    let url: string | null = null;
    drawShareCard({ headline, words }).then(
      (blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setPicture({ blob, url });
      },
      () => { if (live) setNote('failed'); },
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `words` is a new array on every render; the picture is made once per opening
  }, [open, headline]);

  if (!headline || !shareAvailable()) return null;
  if (!open) return <WideButton testID="learn-share" label={s.shareAsk} onPress={() => setOpen(true)} fill="paper" />;
  const send = async () => {
    if (picture && (await shareCard(picture.blob, `${headline} ${shareUrl(target)}`)) === 'saved') setNote('saved');
  };
  return (
    <View style={styles.box}>
      {picture ? <Image testID="learn-share-picture" accessibilityLabel={headline} source={{ uri: picture.url }} style={styles.picture} /> : null}
      {picture ? <WideButton testID="learn-share-send" label={s.shareSend} onPress={() => void send()} fill="paper" /> : null}
      {note ? <Text testID="learn-share-note" style={[styles.note, { color: Colors[theme].textMuted }]}>{note === 'saved' ? s.shareSaved : s.shareFailed}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  picture: { width: '100%', maxWidth: 320, aspectRatio: 1, alignSelf: 'center', borderRadius: radius.md },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
});
