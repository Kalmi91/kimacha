import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, textOnFill } from '@/components/grammar/Brutal';
import { measureHeaderGap } from '@/lib/headerGap';
import { t, stringsFor } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { showMinuteNote } from '@/lib/minuteNote';
import { onActiveMinute, onUsageMilestone, onDayRollover } from '@/lib/usageTimer';
import { DAILY_XP_GOAL, onDailyGoalReached } from '@/lib/dailyXp';
import { pickDayRolloverMessage } from '@/lib/dayRollover';
import { isLongHaulMilestone, pickMilestoneLine } from '@/lib/usageMilestones';

// The usage messages: the milestones (30 min in one go, 30/60 min today), the day's greeting, the midnight line and the daily XP
// goal, written in the language being LEARNED (the goal in the UI language). It slides in, sits for some seconds, slides out.
// Mounted once in the root layout, in the flow between the status bar strip and
// the navigator: it opens a slot of its own height and the screen below gets
// that much shorter, so it never covers a title or a button.
// The slot opens and closes in one step and only the box in it moves, on the native side. A slot whose height was animated
// laid out the whole screen again in every frame.
// On a phone, on a tab, a message that fits between the header's title and its
// feedback button goes there instead, and the screen does not move at all.
// A lesson or an exercise (every screen outside the tabs) never moves: a message that comes there waits for the next tab.
//
// The "+1 minute" of every full active minute is not one of these: the 💬 button shows it (lib/minuteNote.ts).

const MILESTONE_VISIBLE_MS = 4000;
// the midnight line carries the day's numbers, so it needs reading time.
const ROLLOVER_VISIBLE_MS = 8000;
const ANIM_MS = 250;
const PHONE_MAX = 600; // a window narrower than this is a phone
const SLOT_PADDING = 4; // above and below the box
const GAP_MARGIN = 6; // left and right of the box in the header
const SLIDE = 12; // how far above its place the box starts
const NATIVE = Platform.OS !== 'web';

// Where the toast stands: null until its box is measured, then the height of the slot, or the box's place in the header of `route`.
type Place = null | number | { route: string; shiftX: number; top: number; height: number };

// `hidden` (during onboarding) draws nothing, so it does not cover the title.
// `route`: the current route's segments; only the tabs have a header with a gap in it.
export default function UsageToast({ hidden = false, route = '' }: { hidden?: boolean; route?: string }) {
  const { width: windowWidth } = useWindowDimensions();
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { refresh } = useLearner();
  const [asked, setAsked] = useState<{ text: string; visibleMs: number } | null>(null); // the newest message, until it has been shown
  const inLesson = route !== '' && !route.startsWith('(tabs)');
  const visible = asked !== null && !inLesson;
  const [place, setPlace] = useState<Place>(null);
  const origin = useRef<View>(null);
  // Lazy useState rather than useRef().current: the animated values must
  // survive re-renders, but reading a ref during render is not allowed.
  const [open] = useState(() => new Animated.Value(0)); // 0 = the box is not seen, 1 = in its place
  const [slide] = useState(() => open.interpolate({ inputRange: [0, 1], outputRange: [-SLIDE, 0] }));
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
    // The strings are read when a message fires: this lives in the root layout and mounts before onboarding picks the language.
    const show = (text: string, visibleMs = MILESTONE_VISIBLE_MS) => setAsked({ text, visibleMs });

    const unsubscribeMinute = onActiveMinute(showMinuteNote);
    const unsubscribeMilestone = onUsageMilestone(({ scope, minutes }) => {
      const learned = stringsFor(learnedLang.current).usage;
      // the quarter-hour crossings past the first hour draw from their own
      // pool, so an hours-long day never repeats the same congratulation.
      if (scope === 'daily' && isLongHaulMilestone(minutes)) {
        show(pickMilestoneLine(learned.milestoneLong, minutes));
        return;
      }
      const template = scope === 'session' ? learned.milestoneSession : learned.milestoneDaily;
      show(template.replace('{min}', String(minutes)));
    });
    // playing THROUGH midnight, the finished day's stats + a celebration,
    // in the language being learned (same pattern), one line out of a pool.
    const unsubscribeRollover = onDayRollover(({ minutes, words }) => {
      const learned = stringsFor(learnedLang.current).usage;
      show(pickDayRolloverMessage(learned.dayRollover, { minutes, words }), ROLLOVER_VISIBLE_MS);
    });
    // the daily XP goal, reached once a day (lib/dailyXp.ts), in the UI language
    // like the "+1 minute" pill, read when it fires.
    const unsubscribeGoal = onDailyGoalReached(() => show(t().usage.dailyGoalReached(DAILY_XP_GOAL)));
    // the day's greeting, shown once per app start (greetedRef keeps a
    // re-subscribe from repeating it).
    if (greeting && !greetedRef.current) {
      greetedRef.current = true;
      show(greeting);
    }

    return () => {
      unsubscribeMinute();
      unsubscribeMilestone();
      unsubscribeRollover();
      unsubscribeGoal();
    };
  }, [greeting]);

  // A new message, or a lesson opened, ends the one on screen: `over` keeps its slide-out from closing what came after it.
  useEffect(() => {
    if (!asked || inLesson) return;
    let over = false;
    const timer = setTimeout(() => {
      Animated.timing(open, { toValue: 0, duration: ANIM_MS, useNativeDriver: NATIVE }).start(() => {
        if (over) return;
        setAsked(null);
        setPlace(null);
      });
    }, asked.visibleMs);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [asked, inLesson, open]);

  // In only when the box has its place. A toast that replaces another one starts from where that one stands.
  const placed = place !== null;
  useEffect(() => {
    if (visible && placed) Animated.timing(open, { toValue: 1, duration: ANIM_MS, useNativeDriver: NATIVE }).start();
  }, [visible, placed, asked, open]);

  const onBoxLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const openSlot = () => setPlace(height + 2 * SLOT_PADDING);
    // an open slot stays the place of the message that replaces the one in it
    if (typeof place === 'number' || windowWidth >= PHONE_MAX || route === '') {
      openSlot();
      return;
    }
    measureHeaderGap(origin.current, (gap) => {
      if (gap && width + 2 * GAP_MARGIN <= gap.width) {
        // the box is centred in the window, so it is shifted from there to the middle of the gap
        setPlace({ route, shiftX: gap.x + gap.width / 2 - windowWidth / 2, top: gap.y + (gap.height - height) / 2 - SLOT_PADDING, height: height + 2 * SLOT_PADDING });
      } else {
        openSlot();
      }
    });
  };

  const inHeader = place !== null && typeof place !== 'number';
  // the learner has left the header it was placed in: the next one's title may be longer
  if (!asked || !visible || hidden || (inHeader && place.route !== route)) return null;

  return (
    <>
    <View ref={origin} collapsable={false} style={styles.origin} />
    <View
      pointerEvents="none"
      testID={inHeader ? 'usage-toast-header' : 'usage-toast-slot'}
      style={inHeader ? [styles.inHeader, { top: place.top, height: place.height, transform: [{ translateX: place.shiftX }] }] : [styles.slot, windowWidth >= PHONE_MAX && styles.wideSlot, { height: place ?? 0, backgroundColor: g.bg }]}
    >
      <Animated.View testID="usage-toast-content" style={[styles.content, { opacity: open, transform: [{ translateY: slide }] }]}>
        {g.brutal ? (
          // brutalist palette: BrutalBox (corner 0, solid shadow), not a pill.
          <View testID="usage-toast" style={styles.toast} onLayout={onBoxLayout}>
            <BrutalBox fill="b" boxStyle={styles.box}>
              <Text style={[styles.brutalText, { color: textOnFill(g, 'b') }]}>{asked.text}</Text>
            </BrutalBox>
          </View>
        ) : (
          <View
            testID="usage-toast-pill"
            onLayout={onBoxLayout}
            style={[
              styles.toast,
              styles.pill,
              styles.box,
              { backgroundColor: legibleOn(colors.successFill, '#FFFFFF') },
            ]}
          >
            <Text style={styles.text}>{asked.text}</Text>
          </View>
        )}
      </Animated.View>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  slot: { overflow: 'hidden', zIndex: 1 },
  // On a laptop the feedback button stands in the window's corner, beside the message, not under it.
  wideSlot: { zIndex: 0 },
  // Out of the flow and held by its top alone. In the flow the closed slot (height 0) is the most its text may take, Android then measures
  // the text 0 high, and the message was a thin empty strip on the phone (4.3.6). Browsers do not limit it.
  content: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingVertical: SLOT_PADDING },
  origin: { position: 'absolute', top: 0, left: 0, width: 1, height: 1 },
  // over the navigator, which is drawn after it. No elevation: Android draws its shadow as a grey bar across the header while the view fades.
  // Same zIndex as the slot it is measured in: a zIndex that changes while the toast is up re-sorts the native siblings, Android
  // takes the navigator out and puts it back, and the field being typed in loses its focus and the keyboard (every minute, 4.3.5).
  inHeader: { position: 'absolute', left: 0, right: 0, zIndex: 1 },
  toast: { maxWidth: '90%' },
  pill: { borderRadius: 999 },
  box: { paddingHorizontal: 22, paddingVertical: 8 },
  brutalText: { fontSize: 17, fontWeight: '500', textTransform: 'uppercase', textAlign: 'center' },
  text: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
});
