import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { HalfDisc, InnerFrame, Rays } from '@/components/skins/parts';
import type { SkinDecor } from '@/components/skins/types';
import { getDb } from '@/lib/database';
import { dailyPlanPercent } from '@/lib/dailyPlan';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useSkin } from '@/lib/useSkin';

// Socialist realism: an inner 3 px b frame under the 4 px ink frame, a rising sun (semicircle +
// rays, in color b; at night a crescent moon under an arc of stars) above the word, a "Shock worker" badge and a "Daily plan n%" bar under the header.

const FRAME_GAP = 3;
const REFRESH_MS = 30000;

// Today's active minutes relative to one seventh of the weekly goal; refreshed on load and every half minute.
function useDailyPlanPercent(): number {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      Promise.all([getDb().getUsageStats(), getDb().getWeeklyGoalMinutes()])
        .then(([usage, goal]) => {
          if (alive) setPct(dailyPlanPercent(usage.today, goal));
        })
        .catch(() => {
          // a failed read keeps the last percent; the next poll tries again
        });
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return pct;
}

function SzocrealCardFrame({ children }: { children: ReactNode }) {
  const g = useGrammarColors();
  const { shape } = useSkin().skin;
  return (
    <View testID="skin-szocreal-frame">
      {children}
      <InnerFrame testID="decor-szocreal-inner" inset={shape.borderWidth + FRAME_GAP} width={3} color={g.b} />
    </View>
  );
}

const OUTER = 30;
const SUN_RADIUS = 11;
const MOON_RADIUS = 9;

function Sun({ color }: { color: string }) {
  return (
    <View testID="decor-szocreal-sun" style={styles.sky}>
      <Rays testID="decor-szocreal-rays" count={9} spread={80} inner={16} outer={OUTER} color={color} thickness={2} />
      <HalfDisc radius={SUN_RADIUS} color={color} style={{ position: 'absolute', bottom: 0, left: OUTER - SUN_RADIUS }} />
    </View>
  );
}

// The crescent is a disc with a second disc in the card's color over it; the stars are the sun's rays cut to dots.
function Moon({ color, sky }: { color: string; sky: string }) {
  return (
    <View testID="decor-szocreal-moon" style={styles.sky}>
      <Rays testID="decor-szocreal-stars" count={7} spread={80} inner={27} outer={OUTER} color={color} thickness={3} />
      <View style={[styles.disc, { left: OUTER - MOON_RADIUS, bottom: 1, backgroundColor: color }]} />
      <View style={[styles.disc, { left: OUTER - MOON_RADIUS + 6, bottom: 4, backgroundColor: sky }]} />
    </View>
  );
}

function SzocrealWord({ children }: { word: string; children: ReactNode }) {
  const g = useGrammarColors();
  const night = useSkin().mode === 'dark';
  return (
    <View style={styles.word}>
      {night ? <Moon color={g.b} sky={g.paper} /> : <Sun color={g.b} />}
      {children}
    </View>
  );
}

function SzocrealHeader({ children }: { children: ReactNode }) {
  const g = useGrammarColors();
  const pct = useDailyPlanPercent();
  const s = t().settings.themes;
  return (
    <View>
      {children}
      <View testID="skin-szocreal-strip" style={styles.strip}>
        <View testID="skin-szocreal-badge" style={[styles.badge, { backgroundColor: g.a }]}>
          <Text numberOfLines={1} style={[styles.badgeText, { color: g.onA }]}>
            ★ {s.shockWorker}
          </Text>
        </View>
        <View style={styles.plan}>
          <Text testID="skin-szocreal-plan-label" numberOfLines={1} style={[styles.planText, { color: g.ink }]}>
            {s.dailyPlan} {pct}%
          </Text>
          <View style={[styles.track, { borderColor: g.ink }]}>
            <View
              testID="skin-szocreal-plan-fill"
              style={{ width: `${Math.min(100, pct)}%`, height: '100%', backgroundColor: g.b }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // flexShrink: FitText shrinks inside the row container, so its wrapper must too.
  word: { flexShrink: 1, alignItems: 'center', gap: 4 },
  sky: { width: OUTER * 2, height: OUTER },
  disc: { position: 'absolute', width: MOON_RADIUS * 2, height: MOON_RADIUS * 2, borderRadius: MOON_RADIUS },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 },
  badge: { paddingHorizontal: 5, paddingVertical: 3, flexShrink: 1 },
  badgeText: { fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.5 },
  plan: { flex: 1, gap: 3 },
  planText: { fontSize: 9, textTransform: 'uppercase', letterSpacing: 0.3 },
  track: { height: 8, borderWidth: 1 },
});

export const szocrealDecor: SkinDecor = {
  CardFrame: SzocrealCardFrame,
  WordRenderer: SzocrealWord,
  HeaderOrnament: SzocrealHeader,
};
