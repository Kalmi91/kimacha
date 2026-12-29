import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, textOnFill } from '@/components/grammar/Brutal';
import { measureHeaderRow } from '@/lib/headerGap';
import { t, stringsFor } from '@/lib/i18n';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { hasNoteBar, showUsageNote, type UsageNote } from '@/lib/usageNote';
import { onActiveMinute, onUsageMilestone, onDayRollover } from '@/lib/usageTimer';
import { DAILY_XP_GOAL, onDailyGoalReached } from '@/lib/dailyXp';
import { pickDayRolloverMessage } from '@/lib/dayRollover';
import { isLongHaulMilestone, pickMilestoneLine } from '@/lib/usageMilestones';

// The usage messages: the milestones (30 min in one go, 30/60 min today), the day's greeting, the midnight line and the daily XP
// goal, written in the language being LEARNED (the goal in the UI language).
// No message ever moves the screen or covers its content. It stands in the tab's header for some seconds, in the place of the
// title, up to the feedback button. On a screen with a progress bar the bar shows its short form instead (lib/usageNote.ts).
// A lesson or an exercise with neither shows none: the message waits.
// Its size comes from the header, never from its text: a box measured in a closed slot had no text on Android (4.3.6).
// Mounted once in the root layout.
//
// The "+1 minute" of every full active minute only passes through here: the progress bar or the 💬 button shows it.

const MILESTONE_VISIBLE_MS = 4000;
// the midnight line carries the day's numbers, so it needs reading time.
const ROLLOVER_VISIBLE_MS = 8000;
const ANIM_MS = 250;
const MARGIN = 8; // between the box and the window's edge, and the button
const MAX_WIDTH = 460; // on a wide window
const HEIGHT = 48;
const LONG_HEIGHT = 56; // both less than the header, in the middle of the button's height
const SLIDE = 12; // how far above its place the box starts
const RETRY_MS = 1000; // while the screen has no header to stand in
const LONG_TEXT = 70; // letters; more than this is written smaller
const isLong = (text: string) => text.length > LONG_TEXT;
const NATIVE = Platform.OS !== 'web';

type Place = { route: string; left: number; top: number; width: number; height: number };

// `hidden` (during onboarding) draws nothing, so it does not cover the title.
// `route`: the current route's segments; only the tabs have the header it stands in.
export default function UsageToast({ hidden = false, route = '' }: { hidden?: boolean; route?: string }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { refresh, onboarded, target } = useLearner();
  const [asked, setAsked] = useState<{ text: string; visibleMs: number; bar?: UsageNote } | null>(null); // the newest message, until it has been shown
  const inLesson = route !== '' && !route.startsWith('(tabs)');
  const [place, setPlace] = useState<Place | null>(null);
  const origin = useRef<View>(null);
  // Lazy useState rather than useRef().current: the animated values must
  // survive re-renders, but reading a ref during render is not allowed.
  const [open] = useState(() => new Animated.Value(0)); // 0 = the box is not seen, 1 = in its place
  const [slide] = useState(() => open.interpolate({ inputRange: [0, 1], outputRange: [-SLIDE, 0] }));
  // The language being learned, for the milestone text. This mounts before a new learner has picked one, and Settings can change it.
  const learnedLang = useRef<string>('es');
  useEffect(() => {
    if (onboarded) learnedLang.current = target;
  }, [onboarded, target]);

  // greet on the first app open of each calendar day, in the language
  // being learned (same pattern). claimDailyGreeting() is the day marker, so
  // the pill shows once a day even if the app is reopened later.
  const [greeting, setGreeting] = useState<string | null>(null);
  const greetedRef = useRef(false);

  useEffect(() => {
    refresh(['direction']).catch(() => {
      // a failed read means no greeting this time
    });
  }, [refresh]);

  // Only once a language is picked: a new learner of Hungarian was greeted in Spanish (4.3.7).
  useEffect(() => {
    if (!onboarded) return;
    getDb()
      .claimDailyGreeting()
      .then((first) => {
        if (first) setGreeting(stringsFor(learnedLang.current).usage.dailyGreeting);
      })
      .catch(() => {
        // a failed claim means no greeting this time
      });
  }, [onboarded]);

  useEffect(() => {
    // The strings are read when a message fires: this lives in the root layout and mounts before onboarding picks the language.
    const show = (text: string, bar?: UsageNote, visibleMs = MILESTONE_VISIBLE_MS) =>
      // the day's first half hour in one go is both messages at once: the first one stays
      setAsked((now) => (bar && now?.bar?.short === bar.short ? now : { text, visibleMs, bar }));

    const unsubscribeMinute = onActiveMinute(() => showUsageNote({ text: t().usage.plusOneMinute, short: t().usage.plusOneMinute, milestone: false }));
    const unsubscribeMilestone = onUsageMilestone(({ scope, minutes }) => {
      const learned = stringsFor(learnedLang.current).usage;
      const fill = (template: string) => template.replace('{min}', String(minutes));
      const { barMinutes, barSession, barMinutesShort } = t().usage;
      const bar = { text: fill(scope === 'daily' ? barMinutes : barSession), short: fill(barMinutesShort), milestone: true };
      // the quarter-hour crossings past the first hour draw from their own
      // pool, so an hours-long day never repeats the same congratulation.
      if (scope === 'daily' && isLongHaulMilestone(minutes)) {
        show(pickMilestoneLine(learned.milestoneLong, minutes), bar);
        return;
      }
      const template = scope === 'session' ? learned.milestoneSession : learned.milestoneDaily;
      show(fill(template), bar);
    });
    // playing THROUGH midnight, the finished day's stats + a celebration,
    // in the language being learned (same pattern), one line out of a pool.
    const unsubscribeRollover = onDayRollover(({ minutes, words }) => {
      const learned = stringsFor(learnedLang.current).usage;
      show(pickDayRolloverMessage(learned.dayRollover, { minutes, words }), undefined, ROLLOVER_VISIBLE_MS);
    });
    // the daily XP goal, reached once a day (lib/dailyXp.ts), in the UI language
    // like the "+1 minute" pill, read when it fires.
    const unsubscribeGoal = onDailyGoalReached(() =>
      show(t().usage.dailyGoalReached(DAILY_XP_GOAL), { text: t().usage.barGoal(DAILY_XP_GOAL), short: t().usage.barGoalShort(DAILY_XP_GOAL), milestone: true }),
    );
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

  // One turn of the newest message on this screen: find the header, slide in, stay, slide out. A newer message or another
  // screen ends the turn (`over`); a message that was not read to its end comes again there.
  useEffect(() => {
    if (!asked || hidden || (inLesson && !asked.bar)) return;
    let over = false;
    let timer: ReturnType<typeof setTimeout>;
    const leave = () => {
      Animated.timing(open, { toValue: 0, duration: ANIM_MS, useNativeDriver: NATIVE }).start(() => {
        if (over) return;
        setAsked(null);
        setPlace(null);
      });
    };
    const enter = () => {
      if (asked.bar && hasNoteBar()) {
        showUsageNote(asked.bar);
        setAsked(null);
        return;
      }
      if (inLesson) {
        timer = setTimeout(enter, RETRY_MS);
        return;
      }
      measureHeaderRow(origin.current, (row) => {
        if (over) return;
        if (!row) {
          timer = setTimeout(enter, RETRY_MS);
          return;
        }
        const width = Math.min(row.end - 2 * MARGIN, MAX_WIDTH);
        const height = isLong(asked.text) ? LONG_HEIGHT : HEIGHT;
        setPlace({ route, left: row.end - MARGIN - width, top: row.y + (row.height - height) / 2, width, height });
        Animated.timing(open, { toValue: 1, duration: ANIM_MS, useNativeDriver: NATIVE }).start();
        timer = setTimeout(leave, asked.visibleMs);
      });
    };
    timer = setTimeout(enter, 0);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [asked, inLesson, hidden, route, open]);

  const small = !!asked && isLong(asked.text);
  const text = asked && <Text allowFontScaling={false} style={[styles.text, small && styles.smallText, { color: g.brutal ? textOnFill(g, 'b') : '#FFFFFF' }]}>{asked.text}</Text>;
  return (
    <>
      <View ref={origin} collapsable={false} style={styles.origin} />
      {text && place?.route === route && !inLesson && !hidden ? (
        <Animated.View
          testID="usage-toast-header"
          pointerEvents="none"
          style={[styles.inHeader, { left: place.left, top: place.top, width: place.width, height: place.height, opacity: open, transform: [{ translateY: slide }] }]}
        >
          {g.brutal ? (
            // brutalist palette: BrutalBox (corner 0, solid shadow), not a rounded box.
            <BrutalBox testID="usage-toast" fill="b" offset={2} style={styles.fill} boxStyle={[styles.box, styles.fill]}>{text}</BrutalBox>
          ) : (
            <View testID="usage-toast-pill" style={[styles.box, styles.fill, styles.rounded, { backgroundColor: legibleOn(colors.successFill, '#FFFFFF') }]}>{text}</View>
          )}
        </Animated.View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  origin: { position: 'absolute', top: 0, left: 0, width: 1, height: 1 },
  // over the navigator, which is drawn after it. No elevation: Android draws its shadow as a grey bar across the header while the view fades.
  // The zIndex never changes while it is up: that re-sorts the native siblings, Android takes the navigator out and puts it
  // back, and the field being typed in loses its focus and the keyboard (every minute, 4.3.5).
  inHeader: { position: 'absolute', zIndex: 1 },
  fill: { flex: 1 },
  rounded: { borderRadius: 14 },
  box: { paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
  smallText: { fontSize: 12, lineHeight: 14 },
});
