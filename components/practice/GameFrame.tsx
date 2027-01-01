import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, spacing } from '@/constants/Theme';
import { SkinBackdrop } from '@/components/skins/Slots';
import DockedAction, { DOCK_RESERVE, type DockedActionTone } from '@/components/learn/DockedAction';
import { MIN_ANSWER_ROOM, dockScrollInsets } from '@/components/learn/dockScrollInsets';
import { useDockLift } from '@/components/learn/useDockLift';
import { useFieldAboveDock } from '@/components/learn/useFieldAboveDock';
import LevelCounter from '@/components/practice/LevelCounter';
import RoundHeader from '@/components/RoundHeader';
import type { PcicTarget } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { keyboardDismissOnDrag } from '@/lib/keyboardTap';
import { pairOf } from '@/lib/languagePair';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';
import { useWideLayout } from '@/lib/useWideLayout';

// The frame every Practice tab game sits in (see components/practice/modes.ts): level counter and progress on top, the
// content in a scroller (or centered, for the empty state and the summary), the docked action bar above the keyboard,
// and the 💬 feedback button with the card id. Plus the two shared screens: GameEmpty and GameSummary.

export interface GameDock {
  label?: string;
  onPress: () => void;
  tone: DockedActionTone;
  testID: string;
  disabled?: boolean;
}

interface Props {
  /** `<mode>-screen` */
  testID: string;
  target: PcicTarget;
  /** The card the 💬 button reports, e.g. `practice-dictation:o33`. */
  currentCard: string;
  /** Bump after every credited answer: the level counter reads the due words again. */
  creditSeq?: number;
  progress?: { text: string; label: string; done?: number; total?: number };
  /** No level counter on top (the Speak tab has no level of words to count down). Default: it is there, as in the Practice tab. */
  hideLevelCounter?: boolean;
  /** Content above the scroller, outside it (the Speak tab's back link and story progress), so it stays in view. */
  top?: ReactNode;
  dock?: GameDock;
  /** The content sits in the middle of the screen instead of a scroller. */
  centered?: boolean;
  /** Content docked above the tab bar like the dock (the Situations word bank), so it never needs scrolling to; the scroller leaves room for it. */
  footer?: ReactNode;
  /** The scroller goes to its end whenever this changes (a card that grows under its own button). */
  scrollKey?: string | number;
  /** The scroller goes to its end when a dock appears (default). A screen that must open at its top (the Speak intro) switches it off. */
  scrollToEndOnDock?: boolean;
  /** The measured height of the frame (what is below the navigator header and above the tab bar), at every layout. */
  onFrameLayout?: (height: number) => void;
  /** A typed answer field is on screen: when the keyboard opens or closes the scroller goes to its end, so the field ends above the docked bar (as the Sentences card does). */
  keepFieldAboveDock?: boolean;
  children: ReactNode;
}

export default function GameFrame({ testID, target, currentCard, creditSeq = 0, progress, hideLevelCounter = false, top, dock, centered = false, footer, scrollKey, scrollToEndOnDock = true, onFrameLayout, keepFieldAboveDock = false, children }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { dockLift, kbHeight } = useDockLift();
  const [dockH, setDockH] = useState(DOCK_RESERVE);
  const [footerH, setFooterH] = useState(DOCK_RESERVE);
  // Without a dock or a footer nothing sits at the bottom, so no room is kept for one there (the Speak tab's listening
  // round showed a ~120 dp empty band above the tab bar: the dock reserve).
  // A laptop window: the footer stands right under the content, not at the bottom of a tall empty window; a long content
  // still scrolls above it.
  const below = useWideLayout() && Boolean(footer);
  const docked = Boolean(dock || footer);
  // With the keyboard open a chat with a footer ends above the footer too. When it reached down behind the keys, a new bubble
  // pushed the focused field there, Android panned the whole window to it and left it so: the footer stood mid-screen and the
  // header was gone. Only when a field still fits: on a very small phone the pan is what shows it.
  const [frameH, setFrameH] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const clipped = Boolean(footer) && kbHeight > 0 && frameH - scrollTop - footerH - dockLift >= MIN_ANSWER_ROOM;
  // A very low phone (720 x 1280): between the header and the docked Check there is no room for the field, so the level counter
  // goes away while typing. Counted from where the header ends with the counter in it, so taking it away cannot bring it back.
  const [headerEnd, setHeaderEnd] = useState(0);
  const counterAway = Boolean(dock) && !footer && kbHeight > 0 && frameH > 0 && headerEnd > 0 && frameH - headerEnd - dockH - dockLift < MIN_ANSWER_ROOM;
  const insets = dockScrollInsets(footer ? footerH : docked ? dockH : 0, docked || kbHeight > 0 ? dockLift : 0, kbHeight > 0 && !clipped);
  const scroll = useRef<ScrollView>(null);
  // A new dock action (e.g. Next after an answer) scrolls to the end, so the feedback under the options is not left
  // behind the dock (emulator 2026-10-22: "The opposite: …" half hidden under Next). So does a change of `scrollKey`.
  // The footer is measured after that: when it grew (the Speak tab's Help list) the end has moved, so it scrolls again.
  const dockId = dock?.testID;
  const footerRoom = footer && scrollKey !== undefined ? footerH : 0;
  // the chat got shorter: its end, where the field is, comes back into view
  useEffect(() => {
    if ((dockId && scrollToEndOnDock) || scrollKey !== undefined) scroll.current?.scrollToEnd({ animated: true });
  }, [dockId, scrollKey, scrollToEndOnDock, footerRoom, clipped]);
  const keyboardOpen = kbHeight > 0;
  const firstKeyboard = useRef(true);
  useEffect(() => {
    if (firstKeyboard.current) { firstKeyboard.current = false; return; }
    if (keepFieldAboveDock) scroll.current?.scrollToEnd({ animated: true });
  }, [keyboardOpen, keepFieldAboveDock]);
  // what stands under the field (the microphone) must not push it out: the last word is the field's own place. A chat with a footer
  // ends above the footer by itself (`clipped`).
  const above = useFieldAboveDock({ scrollRef: scroll, kbHeight, dockH, dockLift, cardKey: currentCard, on: Boolean(dock) && !footer });
  return (
    <KeyboardAvoidingView
      testID={testID}
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        setFrameH(h);
        onFrameLayout?.(h);
      }}
    >
      <SkinBackdrop />
      {!hideLevelCounter ? (
        <View testID="game-header">
          {/* No screen title: the tab navigator's header already says "Practice". No exit: a tab screen has nothing to leave. */}
          <RoundHeader
            progress={progress?.done !== undefined && progress.total !== undefined ? { done: progress.done, total: progress.total } : undefined}
            center={
              progress ? (
                <Text accessibilityLabel={progress.label} style={[styles.progress, { color: colors.tabIconDefault }]}>
                  {progress.text}
                </Text>
              ) : undefined
            }
            level="-"
            languagePair={pairOf(target)}
            currentCard={currentCard}
          />
          <View
            testID="game-counter-row"
            style={[styles.counterRow, counterAway && styles.away]}
            onLayout={({ nativeEvent: { layout } }) => { if (layout.height > 0) setHeaderEnd(Math.round(layout.y + layout.height)); }}
          >
            <LevelCounter refreshKey={creditSeq} />
          </View>
        </View>
      ) : (
        progress && (
          <View testID="game-header" style={styles.header}>
            <Text accessibilityLabel={progress.label} style={[styles.progress, { color: colors.tabIconDefault }]}>
              {progress.text}
            </Text>
          </View>
        )
      )}
      {top}
      {centered ? (
        <View style={styles.center}>{children}</View>
      ) : (
        <ScrollView
          ref={scroll}
          style={[styles.scroll, { marginBottom: insets.marginBottom }, below && styles.scrollBelow]}
          contentContainerStyle={{ paddingBottom: below ? 0 : insets.paddingBottom }}
          onLayout={(e) => { setScrollTop(Math.round(e.nativeEvent.layout.y)); above.onLayout(e); }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={keyboardDismissOnDrag()}
          onContentSizeChange={(w, h) => { above.onContentSizeChange(w, h); if (keepFieldAboveDock && keyboardOpen) scroll.current?.scrollToEnd({ animated: true }); }}
        >
          {children}
        </ScrollView>
      )}
      {footer && (
        <View
          testID="game-footer"
          style={[styles.footer, { bottom: dockLift, backgroundColor: colors.background }, below && styles.footerBelow]}
          onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
        >
          {footer}
        </View>
      )}
      {dock && (
        <DockedAction
          testID={dock.testID}
          label={dock.label}
          onPress={dock.onPress}
          tone={dock.tone}
          disabled={dock.disabled}
          bottom={dockLift}
          colors={colors}
          onHeight={setDockH}
        />
      )}
      {hideLevelCounter ? <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard={currentCard} /> : null}
    </KeyboardAvoidingView>
  );
}

/** Too few learned words for a round (the same idea as the reading round's empty state); `text` replaces the shared sentence. */
export function GameEmpty({ mode, target, text }: { mode: string; target: PcicTarget; text?: string }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <GameFrame testID={`${mode}-screen`} target={target} currentCard={`practice-${mode}`} centered>
      <Text testID={`${mode}-empty`} style={[styles.emptyText, { color: colors.text }]}>{text ?? t().practiceTab.game.emptyTitle}</Text>
    </GameFrame>
  );
}

/** The end of a round: x of the words right first time, and the New round button (the frame's dock, testID `<mode>-again`). */
export function GameSummary({ mode, target, score, total, creditSeq, onNewRound }: {
  mode: string;
  target: PcicTarget;
  score: number;
  total: number;
  creditSeq?: number;
  onNewRound: () => void;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  return (
    <GameFrame
      testID={`${mode}-screen`}
      target={target}
      currentCard={`practice-${mode}`}
      creditSeq={creditSeq}
      centered
      dock={{ testID: `${mode}-again`, label: s.practiceTab.game.newRound, tone: 'next', onPress: onNewRound }}
    >
      <Text testID={`${mode}-done`} variant="title" style={[styles.doneTitle, { color: colors.text }]}>{s.practiceTab.game.roundDone}</Text>
      <Text testID={`${mode}-score`} style={[styles.score, { color: colors.text }]}>{s.practiceTab.game.score(score, total)}</Text>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.md },
  counterRow: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  away: { display: 'none' },
  progress: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  scroll: { flex: 1 },
  scrollBelow: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', marginBottom: 0 },
  footerBelow: { position: 'relative', bottom: 0 },
  footer: { position: 'absolute', left: 0, right: 0, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
  doneTitle: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, textAlign: 'center' },
  score: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
});
