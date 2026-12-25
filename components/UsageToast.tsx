import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, textOnFill } from '@/components/grammar/Brutal';
import { t, stringsFor } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { onActiveMinute, onUsageMilestone, onDayRollover } from '@/lib/usageTimer';
import { DAILY_XP_GOAL, onDailyGoalReached } from '@/lib/dailyXp';
import { pickDayRolloverMessage } from '@/lib/dayRollover';
import { isLongHaulMilestone, pickMilestoneLine } from '@/lib/usageMilestones';

// "+1 minute wauuuuuuuu" popup: fires once per full active minute (usageTimer's
// onActiveMinute), slides in, sits for a couple seconds, slides out.
// Mounted once in the root layout, in the flow between the status bar strip and
// the navigator: it opens a slot of its own height and the screen below gets
// that much shorter, so it never covers a title or a button on any screen/tab.
//
// the same pill doubles as the milestone celebration (30 min in one go,
// 30/60 min today). A milestone stays up longer and is written in the language
// being LEARNED, not the UI language.

const VISIBLE_MS = 2000;
const MILESTONE_VISIBLE_MS = 4000;
// the midnight line carries the day's numbers, so it needs reading time.
const ROLLOVER_VISIBLE_MS = 8000;
const ANIM_MS = 250;

// `hidden` (during onboarding) draws nothing, so it does not cover the title.
export default function UsageToast({ hidden = false }: { hidden?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { refresh } = useLearner();
  const [visible, setVisible] = useState(false);
  // The toast lives in the root layout, so it mounts BEFORE onboarding picks the
  // native language: reading t() once would freeze the pill in the device locale
  // (seen on the emulator, Spanish UI with an English "+1 minute" pill). Read the
  // strings when the toast actually fires instead.
  const [message, setMessage] = useState(() => t().usage.plusOneMinute);
  const [isMilestone, setIsMilestone] = useState(false);
  // Lazy useState rather than useRef().current: the animated values must
  // survive re-renders, but reading a ref during render is not allowed.
  const [open] = useState(() => new Animated.Value(0)); // 0 = closed slot, 1 = fully open
  const [contentHeight] = useState(() => new Animated.Value(0)); // measured, a long line wraps
  const [slotHeight] = useState(() => Animated.multiply(open, contentHeight));
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Which toast is up. A slide-out's end callback hides the toast only if it is still its own: a new
  // toast's own slide ends the old slide-out early, and that callback must not hide it.
  const toastSeq = useRef(0);
  // language being learned, for the milestone text. Read once on mount,
  // it only changes on the onboarding screen (before this toast can fire).
  const learnedLang = useRef<string>('es');

  // greet on the first app open of each calendar day, in the language
  // being learned (same pattern). claimDailyGreeting() is the day marker, so
  // the pill shows once a day even if the app is reopened later.
  const [greeting, setGreeting] = useState<string | null>(null);
  const greetedRef = useRef(false);

  useEffect(() => {
    const db = getDb();
    refresh(['direction'])
      .then(async learner => {
        if (learner.onboarded) learnedLang.current = learner.target;
        if (await db.claimDailyGreeting()) {
          setGreeting(stringsFor(learnedLang.current).usage.dailyGreeting);
        }
      })
      .catch(() => {
        // a failed read or claim means no greeting this time
      });
  }, [refresh]);

  useEffect(() => {
    const show = (text: string, milestone: boolean, visibleMs?: number) => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      const seq = ++toastSeq.current;
      setMessage(text);
      setIsMilestone(milestone);
      setVisible(true);
      // From where the slot stands: a toast that replaces another one does not close it first. Height has no native driver.
      Animated.timing(open, { toValue: 1, duration: ANIM_MS, useNativeDriver: false }).start();
      hideTimer.current = setTimeout(() => {
        Animated.timing(open, { toValue: 0, duration: ANIM_MS, useNativeDriver: false }).start(() => {
          if (toastSeq.current === seq) setVisible(false);
        });
      }, visibleMs ?? (milestone ? MILESTONE_VISIBLE_MS : VISIBLE_MS));
    };

    const unsubscribeMinute = onActiveMinute(() => show(t().usage.plusOneMinute, false));
    const unsubscribeMilestone = onUsageMilestone(({ scope, minutes }) => {
      const learned = stringsFor(learnedLang.current).usage;
      // the quarter-hour crossings past the first hour draw from their own
      // pool, so an hours-long day never repeats the same congratulation.
      if (scope === 'daily' && isLongHaulMilestone(minutes)) {
        show(pickMilestoneLine(learned.milestoneLong, minutes), true);
        return;
      }
      const template = scope === 'session' ? learned.milestoneSession : learned.milestoneDaily;
      show(template.replace('{min}', String(minutes)), true);
    });
    // playing THROUGH midnight, the finished day's stats + a celebration,
    // in the language being learned (same pattern), one line out of a pool.
    const unsubscribeRollover = onDayRollover(({ minutes, words }) => {
      const learned = stringsFor(learnedLang.current).usage;
      show(pickDayRolloverMessage(learned.dayRollover, { minutes, words }), true, ROLLOVER_VISIBLE_MS);
    });
    // the daily XP goal, reached once a day (lib/dailyXp.ts), in the UI language
    // like the "+1 minute" pill, read when it fires.
    const unsubscribeGoal = onDailyGoalReached(() => show(t().usage.dailyGoalReached(DAILY_XP_GOAL), true));
    // the day's greeting, shown once per app start (greetedRef keeps a
    // re-subscribe from repeating it).
    if (greeting && !greetedRef.current) {
      greetedRef.current = true;
      show(greeting, true);
    }

    return () => {
      unsubscribeMinute();
      unsubscribeMilestone();
      unsubscribeRollover();
      unsubscribeGoal();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
    // open is a stable useState value; it is listed only because show() animates it.
  }, [greeting, open]);

  if (!visible || hidden) return null;

  const fill = isMilestone ? 'b' : 'a';
  return (
    <Animated.View pointerEvents="none" testID="usage-toast-slot" style={[styles.slot, { height: slotHeight, backgroundColor: g.bg }]}>
      <View style={styles.content} onLayout={(e) => contentHeight.setValue(e.nativeEvent.layout.height)}>
        {g.brutal ? (
          // brutalist palette: BrutalBox (corner 0, solid shadow), not a pill.
          <View testID="usage-toast" style={styles.toast}>
            <BrutalBox fill={fill} boxStyle={isMilestone ? styles.milestoneBox : styles.box}>
              <Text style={[styles.brutalText, { color: textOnFill(g, fill) }, isMilestone && styles.milestoneText]}>{message}</Text>
            </BrutalBox>
          </View>
        ) : (
          <View
            testID="usage-toast-pill"
            style={[
              styles.toast,
              styles.pill,
              isMilestone ? styles.milestoneBox : styles.box,
              { backgroundColor: isMilestone ? legibleOn(colors.successFill, '#FFFFFF') : colors.tint },
            ]}
          >
            <Text style={[styles.text, !isMilestone && { color: colors.onTint }, isMilestone && styles.milestoneText]}>{message}</Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // the content hangs from the slot's lower edge, so it slides down as the slot opens.
  slot: { overflow: 'hidden', justifyContent: 'flex-end' },
  content: { flexShrink: 0, alignItems: 'center', paddingVertical: 4 },
  toast: { maxWidth: '90%' },
  pill: { borderRadius: 999 },
  box: { paddingHorizontal: 18, paddingVertical: 4 },
  // a milestone gets a wider, bolder box than the every-minute toast.
  milestoneBox: { paddingHorizontal: 22, paddingVertical: 8 },
  brutalText: { fontSize: 15, fontWeight: '500', textTransform: 'uppercase' },
  text: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  milestoneText: {
    fontSize: 17,
    textAlign: 'center',
  },
});
