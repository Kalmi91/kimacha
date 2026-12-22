import { useEffect, useState } from 'react';
import { Platform, Pressable, StatusBar as RNStatusBar, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { nextTintIndex, tintColor } from '@/lib/statusBarTints';
import { useGrammarColors } from '@/lib/grammarColors';
import Colors from '@/constants/Colors';
import { contrastRatio } from '@/lib/contrast';

// "I'd like a bluish strip at the top of the app so that the clock and the battery
// level are visible ... when I tap it, it should switch between the blues, there should be 5
// different variants, and it should cycle round".
//
// The band sits above the navigator, so the app content no longer runs under
// the system clock. Height is the status-bar inset: Android reports it, iOS
// gets the standard notch height, web has no system bar at all.
const BAND_HEIGHT =
  Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 24 : Platform.OS === 'ios' ? 47 : 0;

export default function StatusBarStrip() {
  const [tint, setTint] = useState(0);
  const g = useGrammarColors();

  useEffect(() => {
    getDb().getStatusBarTint().then(setTint).catch(() => {
      // a failed read leaves the tint at its default
    });
  }, []);

  // Night: a fixed flat strip (extra.statusBar), no tint cycle.
  const fixed = g.extra.statusBar;

  const cycle = () => {
    if (fixed) return;
    const next = nextTintIndex(tint);
    setTint(next);
    getDb().setStatusBarTint(next).catch(() => {
      // the new tint is already on screen; a failed write only means it is not remembered
    });
  };

  if (BAND_HEIGHT === 0) return null;

  // The icons follow the strip's own colour: dark ones on a white or pink strip (where white would hardly show).
  const strip = fixed ?? tintColor(tint);

  return (
    <>
      <StatusBar style={contrastRatio(Colors.light.card, strip) < 2 ? 'dark' : 'light'} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t().a11y.statusBarTint}
        onPress={cycle}
        style={[
          styles.band,
          { height: BAND_HEIGHT, backgroundColor: strip },
          // brutalist palette: a 2.5 px ink line at the bottom of the band.
          g.brutal && !fixed && { borderBottomWidth: 2.5, borderBottomColor: g.ink },
        ]}
        testID="status-bar-strip"
      />
    </>
  );
}

const styles = StyleSheet.create({
  band: {
    width: '100%',
  },
});
