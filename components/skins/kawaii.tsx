import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import type { SkinDecor } from '@/components/skins/types';
import { useSkin } from '@/lib/useSkin';

// Kawaii: a smiling face icon above the word (circle, two eyes, smile: made of Views, in the theme's
// pink `icon` colour), a heart in the header. In dark mode the face sleeps: closed eyes and a "z z" beside it.

const FACE = 30;

function Face({ color, asleep }: { color: string; asleep: boolean }) {
  const eye = asleep ? [styles.closedEye, { borderColor: color }] : [styles.eye, { backgroundColor: color }];
  return (
    <View testID="decor-kawaii-face" pointerEvents="none" style={[styles.face, { borderColor: color }]}>
      <View style={[styles.eyes, asleep && styles.closedEyes]}>
        <View style={eye} />
        <View style={eye} />
      </View>
      <View style={[styles.smile, { borderColor: color }]} />
      {asleep && (
        <View testID="decor-kawaii-zz" style={styles.zz}>
          <Text style={[styles.z, { color }]}>z</Text>
          <Text style={[styles.z, styles.bigZ, { color }]}>z</Text>
        </View>
      )}
    </View>
  );
}

function KawaiiWord({ children }: { word: string; children: ReactNode }) {
  const { colors: g, mode } = useSkin();
  return (
    <View style={styles.word}>
      <Face color={g.extra.icon ?? g.a} asleep={mode === 'dark'} />
      {children}
    </View>
  );
}

function KawaiiHeader({ children }: { children: ReactNode }) {
  const { colors: g } = useSkin();
  return (
    <View>
      <View testID="decor-kawaii-heart" pointerEvents="none" style={styles.heartRow}>
        <Text style={[styles.heart, { color: g.extra.icon ?? g.a }]}>♥</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // flexShrink: the FitText shrinks inside the row container, so its wrapper has to as well.
  word: { flexShrink: 1, alignItems: 'center', gap: 6 },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  eyes: { flexDirection: 'row', gap: 8, marginTop: -2 },
  eye: { width: 3, height: 3, borderRadius: 1.5 },
  closedEyes: { gap: 5 },
  closedEye: { width: 6, height: 3, borderBottomWidth: 2, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  // Out of the layout, so the word stays centred under the face.
  zz: { position: 'absolute', left: FACE, top: -8, flexDirection: 'row', alignItems: 'flex-end' },
  z: { fontSize: 11, lineHeight: 13 },
  bigZ: { fontSize: 15, lineHeight: 17, marginBottom: 5 },
  smile: {
    width: 12,
    height: 6,
    marginTop: 3,
    borderWidth: 0,
    borderBottomWidth: 2,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  heartRow: { alignItems: 'center', marginBottom: 2 },
  heart: { fontSize: 18 },
});

export const kawaiiDecor: SkinDecor = {
  WordRenderer: KawaiiWord,
  HeaderOrnament: KawaiiHeader,
};
