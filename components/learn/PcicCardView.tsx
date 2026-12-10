import { useRef, useState } from 'react';
import { View, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Text } from '@/components/KText';
import { TitleText, themedInkEdgeStyle, ProgressBar, ActionButton } from '@/components/grammar/Themed';
import { dismissKeyboardOnTap, keyboardDismissOnDrag } from '@/lib/keyboardTap';
import { useWebKeyboardOpen, WEB_TYPING_PADDING } from '@/lib/webKeyboard';
import { speak } from '@/lib/speech';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { speechLang } from '@/lib/languages';
import { DAILY_XP_GOAL } from '@/lib/dailyXp';
import { suggestedGrade } from '@/lib/pcicMatch';
import { articleOptionsFor, articlePickerApplies, articleRowAppliesForPos, type ArticlePick } from '@/lib/articlePicker';
import { LEARNING_STEPS } from '@/lib/sm2';
import { PCIC_NEW_BONUS_STEP, PCIC_NEW_BONUS_STEPS, countFinishedToday, dayProgressPercent, finishedInBatch } from '@/lib/pcicSession';
import { posOf } from '@/lib/pcicPos';
import ScreenFeedback from '@/lib/screenFeedback';
import SpeakButton from '@/components/SpeakButton';
import BadgeRow from '@/components/learn/BadgeRow';
import CardShell from '@/components/learn/CardShell';
import CardNote from '@/components/learn/CardNote'; import HuAnswerHint from '@/components/learn/HuAnswerHint';
import { SkinBackdrop, SkinHeader, SkinSpeakLabel, SkinWord } from '@/components/skins/Slots';
import DockedAction from '@/components/learn/DockedAction'; import WebSoundHint from '@/components/learn/WebSoundHint';
import BeginnerCard from '@/components/learn/BeginnerCard'; import LearnMatchWindow from '@/components/learn/LearnMatchWindow'; import RecallCard from '@/components/learn/RecallCard';
import { introSides } from '@/lib/learn/introCard';
import { compactTypingNeeded, dockScrollInsets, shortWindow } from '@/components/learn/dockScrollInsets';
import { useAnswerAboveKeys } from '@/components/learn/useAnswerAboveKeys'; import { useAnswerInput } from '@/components/learn/AnswerInput';
import PcicRevealedAnswer, { SpainFormLabel } from '@/components/learn/PcicRevealedAnswer';
import MistakesEntry from '@/components/learn/MistakesEntry';
import MoreNewAsk from '@/components/learn/MoreNewAsk';
import FatigueOffer from '@/components/learn/FatigueOffer';
import RetypePractice, { useRetypeRowScroll, type RetypeHandle } from '@/components/learn/RetypePractice';
import LevelPickerSheet from '@/components/LevelPickerSheet';
import { BrutalBox, textOnFill } from '@/components/grammar/Brutal';
import { infoButtonVisible, questionSentenceOf } from '@/lib/infoGate';
import { noteLessonFor } from '@/lib/grammar/noteLesson';
import FitText from '@/components/FitText'; import DoneBadge from '@/components/DoneBadge';
import type { usePcicSession } from '@/lib/learn/usePcicSession';
import { styles } from './pcicStyles';
import { spainFormsInAnswer, spainFormsInCardSentence } from '@/lib/spainForms';

// Everything the PCIC card view reads from the session hook (lib/learn/usePcicSession.ts).
// The intro card's four are optional so a screen rendered on its own (no A1 intro) needs none of them.
type IntroProps = 'introActive' | 'introKey' | 'handleIntroLearned' | 'handleIntroNotYet' | 'matchWindow' | 'handleMatchDone' | 'recallCard' | 'handleRecall' | 'flowRows';
export type PcicCardViewProps = Omit<ReturnType<typeof usePcicSession>, 'srsDay' | 'dayDone' | IntroProps> & { srsDay?: string; dayDone?: boolean }
  & Partial<Pick<ReturnType<typeof usePcicSession>, IntroProps>>;

export default function PcicCardView({
  loading,
  level,
  setLevelSheetOpen,
  newOrder,
  dueRemaining,
  newRemaining,
  doneToday,
  xpToday,
  lastGraded,
  handleUndo, dayDone,
  askMoreNew,
  handleAskMoreNew,
  handleDeclineMoreNew,
  levelSheetOpen,
  allLevelCards,
  target,
  examRow,
  openPlacement,
  handleSelectLevel,
  sourceLang,
  dockLift,
  kbHeight,
  dockH,
  setDockH,
  languagePair,
  current,
  currentItem,
  allCards,
  sessionAnswered,
  sessionNew,
  sessionAgain,
  handleMoreNew,
  queue,
  progressQueue = queue,
  parkedCards = [],
  tired,
  showTired,
  handleTired,
  fatigueOffer,
  handleFatigueOfferAccept,
  handleFatigueOfferDecline,
  today, srsDay = today,
  batchBase,
  answerText,
  promptSource,
  noteOpenFor,
  setNoteOpenFor,
  grade,
  articlePick,
  setArticlePick,
  typedAnswer,
  strictAccents,
  setTypedAnswer,
  cardSeq,
  inputRef,
  handleCheck,
  handleGrade,
  handleDontLearn,
  introActive = false, introKey = '', handleIntroLearned, handleIntroNotYet, matchWindow, handleMatchDone, recallCard, handleRecall,
}: PcicCardViewProps) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  // On a phone browser the keyboard leaves room for little more than the card: the counts, the mistakes entry and the progress
  // bar step aside while typing, so the prompt and the field fit together.
  const webKeyboardOpen = useWebKeyboardOpen();
  const typingPadding = webKeyboardOpen ? WEB_TYPING_PADDING : null;
  // FB659 retype: the docked bar is its Check until it is checked, then steps aside while the field keeps the keyboard; the card is scrolled so the field sits
  // above the keys before they open (otherwise the window pans and the header slides under the status bar).
  const scrollRef = useRef<ScrollView>(null), promptRef = useRef<View>(null);
  const [retypeOpenKey, setRetypeOpenKey] = useState(''); const retypeRef = useRef<RetypeHandle>(null); const [retypePending, setRetypePending] = useState(false);
  const [retypeFocused, setRetypeFocused] = useState(false); const rowScroll = useRetypeRowScroll(scrollRef);
  const { height: windowH } = useWindowDimensions();
  const fieldBesidePrompt = Platform.OS === 'android' && shortWindow(windowH);
  const compactTyping = Platform.OS === 'android' && !grade && compactTypingNeeded(windowH, kbHeight, dockLift);
  const retypeKey = current ? `${current.itemId}-${cardSeq}` : '';
  const retypeOpen = !!retypeKey && retypeOpenKey === retypeKey, retypeChecking = retypeOpen && retypePending;
  const scrollToRetype = (block: View) => {
    setRetypeFocused(true);
    const inner = (scrollRef.current as unknown as { getInnerViewRef?: () => View | null } | null)?.getInnerViewRef?.();
    if (inner) block.measureLayout(inner as never, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: false }), () => {});
  };
  const { setScrollerH, stepAside, onFieldLayout, relayout } = useAnswerAboveKeys(scrollRef, inputRef, kbHeight, dockH, dockLift, !!currentItem && noteOpenFor === currentItem.id, { compact: compactTyping, promptRef, cardKey: retypeKey });
  // The keyed field stays mounted beside the prompt while optional details move below it on short screens.
  const field = useAnswerInput({
    target, cardKey: `pcic-in-${current?.itemId}-${cardSeq}`, ready: false, inputRef, onLayout: onFieldLayout,
    style: fieldBesidePrompt && { marginTop: 8 },
    value: typedAnswer, onChangeText: setTypedAnswer,
    onSubmitEditing: grade ? () => { const ng = suggestedGrade(grade); ng && handleGrade(ng); } : handleCheck,
    returnKeyType: compactTyping ? 'done' : undefined, editable: !grade,
    placeholder: s.card.typeIn(target), placeholderTextColor: colors.tabIconDefault,
  });

  // The header's FIRST chip is the selected level,
  // tapping it opens the level picker sheet; the existing four chips are unchanged.
  // A BadgeRow chip row instead of the old single-line text header (`s.pcic.header`);
  // the four numbers are the same, just from separate i18n keys (badgeTotal/Due/New/Done).
  // The "My mistakes" entry is a standalone component (with its own
  // loading) so that this file (785 lines) does not grow past 800; it only
  // renders if there is a loaded bundle.

  // The 💬 button sits in the header row's right end (the Learn tab has no navigator header); its card context follows the
  // screen: the sentence card, the done screen, or the word card on top.
  const feedbackCard = recallCard ? `learn:a1:recall:${recallCard.itemId}` : matchWindow ? 'learn:a1:match' : introActive && current ? `learn:a1:intro:${current.itemId}` : current && currentItem ? `pcic:${current.itemId}` : 'pcic';

  const headerRow = (
    <SkinHeader>
    {/* Row 1: the level chip on the left, undo + 💬 on the right (💬 is the level chip's size).
        Row 2: the five count chips in one line. One wrapper, so the done screen's container gap does not
        land between the two rows (SkinHeader is a fragment when the skin has no header ornament). */}
    <View>
    <View style={styles.headerRow}>
      <View style={styles.headerActions}>
      {g.brutal ? (
        // The level chip box (active = filled).
        <BrutalBox testID="learn-level-chip" fill="a" offset={2} boxStyle={styles.brutalLevelChip} onPress={() => setLevelSheetOpen(true)}>
          <Text style={[styles.levelChipText, { color: g.onFill, fontWeight: '500' }]}>{level} ▾</Text>
        </BrutalBox>
      ) : (
        <Pressable testID="learn-level-chip" style={[styles.levelChip, { backgroundColor: colors.tint }]} onPress={() => setLevelSheetOpen(true)}>
          <Text style={[styles.levelChipText, { color: colors.onTint }]}>{level} ▾</Text>
        </Pressable>
      )}
      {showTired && (
        <Pressable testID="learn-tired" accessibilityRole="button" accessibilityLabel={s.pcic.tired}
          accessibilityState={{ selected: tired }} onPress={handleTired} style={styles.tiredButton}>
          <BrutalBox fill={tired ? 'a' : 'paper'} offset={2} boxStyle={styles.tiredButtonBox}>
            <Text style={[styles.tiredButtonText, { color: textOnFill(g, tired ? 'a' : 'paper') }]}>{s.pcic.tired}</Text>
          </BrutalBox>
        </Pressable>
      )}
      </View>
      <View style={styles.headerIcons}>
        {lastGraded && (
          <Pressable onPress={handleUndo} hitSlop={12} style={styles.resetBtn} accessibilityLabel={s.pcic.undo}>
            <Text style={[styles.resetIcon, { color: colors.text }]}>↶</Text>
          </Pressable>
        )}
        <ScreenFeedback placement="inline" level={level} languagePair={languagePair} currentCard={feedbackCard} />
      </View>
    </View>
    {!webKeyboardOpen && !compactTyping && (
    <View style={styles.badgeRowWrap}>
      <BadgeRow
        singleLine
        colors={colors}
        items={[
          { label: s.pcic.badgeTotal(newOrder.length) },
          { label: s.pcic.badgeDue(dueRemaining), tone: 'blue' },
          { label: s.pcic.badgeNew(newRemaining), tone: 'green' },
          { label: s.pcic.badgeDone(doneToday) },
          { label: s.pcic.badgeXp(xpToday, DAILY_XP_GOAL), tone: 'accent', accessibilityLabel: s.pcic.badgeXpA11y(xpToday, DAILY_XP_GOAL), tabular: true },
        ]}
      />
    </View>
    )}
    </View>
    {!webKeyboardOpen && !compactTyping && <MistakesEntry colors={colors} />}
    </SkinHeader>
  );

  if (loading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  // The level picker sheet, the same on every screen of the card (typing, intro, the questions, the done screen).
  const levelSheet = (
    <LevelPickerSheet
      visible={levelSheetOpen}
      active={level}
      cards={allLevelCards} srsDay={srsDay}
      colors={colors}
      title={s.pcic.chooseLevel}
      target={target}
      exam={examRow}
      onPlacement={openPlacement} dayDone={dayDone}
      onSelect={handleSelectLevel}
      onClose={() => setLevelSheetOpen(false)}
    />
  );

  // The A1 next-day recall card (components/learn/RecallCard.tsx) comes first, before the matching window and the queue.
  if (recallCard && handleRecall) {
    return <View style={[styles.container, { backgroundColor: colors.background }]}><SkinBackdrop />{headerRow}{levelSheet}<RecallCard key={recallCard.itemId} sides={recallCard.sides} target={target} colors={colors} onAnswer={handleRecall} onDockHeight={setDockH} dockH={dockH} dockLift={dockLift} /></View>;
  }
  // The A1 matching window (components/learn/LearnMatchWindow.tsx) comes before the next card; the header (with the 💬 button) stays.
  if (matchWindow && handleMatchDone) {
    return <View style={[styles.container, { backgroundColor: colors.background }]}><SkinBackdrop />{headerRow}{levelSheet}<LearnMatchWindow key={matchWindow.key} window={matchWindow} colors={colors} onDone={handleMatchDone} /></View>;
  }

  // FB542: today's new words are done but reviews are left: the question replaces the card until it is answered.
  // The header (with the 💬 button) stays.
  if (askMoreNew && current && currentItem) {
    return (
      <View style={[styles.container, styles.doneContainer, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {headerRow}
        {levelSheet}
        <MoreNewAsk colors={colors} onPick={handleAskMoreNew} onDecline={handleDeclineMoreNew} />
      </View>
    );
  }

  if (fatigueOffer && current && !grade) {
    return (
      <View style={[styles.container, styles.doneContainer, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {headerRow}
        {levelSheet}
        <FatigueOffer colors={colors} offer={fatigueOffer} onAccept={handleFatigueOfferAccept} onDecline={handleFatigueOfferDecline} />
      </View>
    );
  }

  if (!current || !currentItem) {
    // How many PCIC items are already introduced (not in 'new' state) in the whole
    // list, for the done screen's own progress bar.
    const introducedCount = [...allCards.values()].filter((c) => c.state !== 'new').length;
    const introducedPct = newOrder.length > 0 ? (introducedCount / newOrder.length) * 100 : 0;
    return (
      <View style={[styles.container, styles.doneContainer, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {headerRow}
        {levelSheet}
        <View style={styles.doneHeader}>
          {/* drawn badge (check mark + confetti) instead of the 🎉 emoji, in the neo-brutalist style. */}
          <DoneBadge />
          <TitleText variant="title" style={[styles.title, { color: colors.text }]}>{s.pcic.doneTitle}</TitleText>
        </View>
        {parkedCards.length > 0 && (
          <Text testID="learn-parked-note" style={{ color: colors.text, textAlign: 'center' }}>{s.pcic.parkedNote(parkedCards.length)}</Text>
        )}
        {g.brutal ? (
          <View style={styles.tilesRow}>
            {([['b', sessionAnswered, s.pcic.tileAnswered], ['paper', sessionNew, s.pcic.tileNew], ['a', sessionAgain, s.pcic.tileAgain]] as const).map(([fill, n, label]) => (
              <BrutalBox key={label} testID="learn-done-tile" fill={fill} style={styles.brutalTile} boxStyle={styles.brutalTileBox}>
                <Text style={[styles.tileNumber, { color: textOnFill(g, fill), fontWeight: '500' }]}>{n}</Text>
                <Text style={[styles.tileLabel, { color: textOnFill(g, fill) }]}>{label}</Text>
              </BrutalBox>
            ))}
          </View>
        ) : (
        <View style={styles.tilesRow}>
          <View style={[styles.tile, { backgroundColor: '#38BDF8' }]}>
            <Text style={styles.tileNumber}>{sessionAnswered}</Text>
            <Text style={styles.tileLabel}>{s.pcic.tileAnswered}</Text>
          </View>
          <View style={[styles.tile, { backgroundColor: colors.successFill }]}>
            <Text style={styles.tileNumber}>{sessionNew}</Text>
            <Text style={styles.tileLabel}>{s.pcic.tileNew}</Text>
          </View>
          <View style={[styles.tile, { backgroundColor: '#F472B6' }]}>
            <Text style={styles.tileNumber}>{sessionAgain}</Text>
            <Text style={styles.tileLabel}>{s.pcic.tileAgain}</Text>
          </View>
        </View>
        )}
        <View style={styles.introducedBlock}>
          <Text style={[styles.introducedLabel, { color: colors.tabIconDefault }]}>
            {s.pcic.introduced(introducedCount, newOrder.length)}
          </Text>
          <ProgressBar pct={introducedPct} trackStyle={styles.introducedTrack} trackColor={colors.card} fillStyle={styles.introducedFill} fillColor="#38BDF8" />
        </View>
        {newOrder.some((id) => !allCards.has(id) || allCards.get(id)!.state === 'new') && (
          // +5 / +10 / +15 new words, in one row (the +10 testID is unchanged: learn-more-new).
          <View style={styles.moreNewBlock}>
            <Text style={[styles.moreNewHint, { color: colors.tabIconDefault }]}>{s.pcic.moreNewHint}</Text>
            <View style={styles.moreNewRow}>
              {PCIC_NEW_BONUS_STEPS.map((n) => {
                const testID = n === PCIC_NEW_BONUS_STEP ? 'learn-more-new' : `learn-more-new-${n}`;
                return (
                  <ActionButton
                    key={n}
                    testID={testID}
                    accessibilityLabel={s.pcic.moreNew(n)}
                    label={s.pcic.moreNewShort(n)}
                    onPress={() => handleMoreNew(n)}
                    brutalStyle={styles.moreNewBtn}
                    classicStyle={[styles.checkBtn, styles.moreNewBtn, { backgroundColor: '#38BDF8' }]}
                    classicTextStyle={styles.checkBtnText}
                  />
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  }

  // The progress bar under the header is built from the persisted `doneToday`
  // daily count (not from `sessionAnswered`, which resets on every mount), so that
  // it shows the real daily progress after a tab switch or an app restart,
  // and does not jump back to empty.
  // The bar shows what remains of TODAY's batch (empty at the first
  // card, full at the last, it does not restart mid-batch; lib/pcicSession.ts
  // dayProgressPercent). The earlier measurement by sets of 10 restarted at every 10th card.
  // After +N it shows the progress of the new batch (finishedInBatch), not the day's total.
  const barPct = dayProgressPercent(
    finishedInBatch(countFinishedToday([...allCards.values()], progressQueue, today), batchBase.day === today && batchBase.level === level ? batchBase.n : 0),
    queue.length
  );

  // The A1 beginner card (components/learn/BeginnerCard.tsx) takes the place of the typing card of a brand-new A1 word; the header,
  // the progress bar and the level sheet stay.
  const intro = introActive ? introSides(currentItem, target, sourceLang) : null;
  if (intro && handleIntroLearned && handleIntroNotYet) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <SkinBackdrop />
        {headerRow}
        {levelSheet}
        <ProgressBar testID="learn-progress" continuous pct={barPct} brutalStyle={styles.brutalProgress} trackStyle={styles.progressTrack} trackColor={colors.card} fillStyle={styles.progressFill} fillColor={colors.tint} fillProps={{ testID: 'learn-progress-fill' }} />
        <BeginnerCard key={introKey} sides={intro} target={target} colors={colors} onLearned={handleIntroLearned} onNotYet={handleIntroNotYet} onDockHeight={setDockH} dockH={dockH} dockLift={dockLift} />
      </View>
    );
  }
  // The page/step badge placed at the top of the card (CardShell's chip prop),
  // in place of the earlier stepBadge texts in sectionRow.
  const chipLabel =
    current.state === 'new'
      ? s.pcic.newBadge
      : current.state === 'learning' && LEARNING_STEPS > 1
        ? s.pcic.learningStep(current.step + 1, LEARNING_STEPS)
        : undefined;

  // Part-of-speech chip under the word, from the Spanish form (lib/pcicPos.ts).
  // posOf runs only for es as the target language (the
  // rule/corpus is built on Spanish word forms, it makes no sense for English as the target).
  // English and Hungarian decks carry the part of speech on the card itself (FB660); a sentence never gets a chip.
  const pos = target === 'es' ? posOf(currentItem) : (target === 'en' || target === 'hu') && currentItem.kind !== 'sentence' && currentItem.pos ? { pos: currentItem.pos } : null;
  // German decks carry the part of speech on the card itself: only a noun (or an unknown) gets the der / die / das row.
  const rowPos = target === 'de' ? (currentItem.pos ? { pos: currentItem.pos } : null) : pos;
  // FB622/FB623: an (i) whose note has the answer waits for Check; FB621/FB634: a hint-less card shows its prompt-language sentence.
  const hasNote = (!!currentItem.note || !!currentItem.image) && infoButtonVisible(`${currentItem.note ?? ''} ${noteLessonFor(currentItem.noteLesson, target, sourceLang)?.title ?? ''}`, answerText, !!grade);
  const questionSentence = grade ? undefined : questionSentenceOf(currentItem, sourceLang, answerText);
  const noteOpen = hasNote && noteOpenFor === currentItem.id;

  // The docked Check bar switches to "Next" after reveal,
  // in the same place/size, with the suggested grade in the label.
  const nextGrade = grade ? suggestedGrade(grade) : null;
  const dockInsets = dockScrollInsets(dockH, dockLift, kbHeight > 0);
  // The keyed field stays mounted beside the prompt while optional details move below it on short screens.

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }, typingPadding]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SkinBackdrop />
      {headerRow}
      {levelSheet}

      {!webKeyboardOpen && !compactTyping && (
      <ProgressBar
        testID="learn-progress"
        continuous
        pct={barPct}
        brutalStyle={styles.brutalProgress}
        trackStyle={styles.progressTrack}
        trackColor={colors.card}
        fillStyle={styles.progressFill}
        fillColor={colors.tint}
        fillProps={{ testID: 'learn-progress-fill' }}
      />
      )}

      <ScrollView
        ref={scrollRef}
        onLayout={(e) => { rowScroll.setViewportH(e.nativeEvent.layout.height); setScrollerH(e.nativeEvent.layout.height); }}
        style={[styles.cardScroll, { marginBottom: dockInsets.marginBottom }]}
        contentContainerStyle={[styles.cardScrollContent, { paddingBottom: retypeOpen ? Math.max(dockInsets.paddingBottom, windowH * 0.6) : dockInsets.paddingBottom + (kbHeight > 0 ? relayout : 0) }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissOnDrag()}
      >
        <CardShell
          compact
          colors={colors}
          chip={chipLabel}
          chipTone={current.state === 'new' ? 'new' : 'neutral'}
          onPress={dismissKeyboardOnTap}
        >
          {/* the 🔊 next to the word speaks the English again (added afterwards),
              with the same call as the read-aloud on opening a card. */}
          <View ref={promptRef} collapsable={false} style={styles.wordRow}>
            {/* a long word / sentence ("reason (justification)", "they are
                going to arrive") with a font size that depends on its length and a shrinking width;
                without this the native row extended beyond the card and its left edge was clipped. */}
            <SkinWord word={promptSource ?? ''} lang={sourceLang}>
              <FitText variant="word" base={32} maxLines={compactTyping ? 2 : 3} reserve={150} style={[styles.frontText, { color: colors.text }]}>
                {promptSource ?? ''}
              </FitText>
            </SkinWord>
            {/* the senior theme puts a text label under the 🔊 (SkinSpeakLabel). */}
            <View style={{ alignItems: 'center' }}>
              <SpeakButton onPress={() => speak(promptSource ?? '', speechLang(sourceLang))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
              <SkinSpeakLabel />
            </View>
          </View>
          <WebSoundHint langs={[sourceLang, target]} color={colors.warning} />{fieldBesidePrompt && field.row}{fieldBesidePrompt && field.input}
          {sourceLang === 'es' && <SpainFormLabel forms={spainFormsInAnswer(promptSource ?? '')} label={s.pcic.spainLabel} color={colors.text} testID="pcic-prompt-spain" />}
          {/* a short sentence under the word when the question has several
              meanings; the part marked `*…*` is bold + pink underline, the asterisks are not
              visible. It stays while typing and after Check; the read-aloud does not change. */}
          {currentItem.hint && (
            <Text testID="learn-hint" style={[styles.hintText, { color: colors.tabIconDefault }]}>
              {currentItem.hint.split('*').map((part, i) =>
                i % 2 === 1 ? (
                  <Text key={i} style={[styles.hintMark, { color: colors.text }]}>{part}</Text>
                ) : (
                  part
                )
              )}
            </Text>
          )}
          {!!questionSentence && <Text testID="learn-question-sentence" style={[styles.hintText, { color: colors.tabIconDefault }]}>{questionSentence}</Text>}
          {!!questionSentence && sourceLang === 'es' && <SpainFormLabel forms={spainFormsInCardSentence(currentItem, questionSentence)} label={s.pcic.spainLabel} color={colors.text} testID="pcic-question-sentence-spain" />}
          {/* the chip (part of speech) + the section appear in the same row
              while typing and after reveal, so that the item can be told apart even with an English
              prompt that repeats three times. */}
          <View style={styles.sectionRow}>
            {pos && (
              <View testID="learn-pos" style={[styles.posChip, { backgroundColor: colors.background }, themedInkEdgeStyle(g)]}>
                <Text style={[styles.posChipText, { color: colors.tabIconDefault }]}>
                  {pos.gender ? `${s.pos[pos.pos]} · ${pos.gender}` : s.pos[pos.pos]}
                </Text>
              </View>
            )}
            <Text style={[styles.sectionText, { color: colors.tabIconDefault }]}>{currentItem.section}</Text>
            {/* (i) only on a card with an explanation; tapping toggles the
                card's `note` below the chip row (it does not cover the Check bar or the 💬). */}
            {hasNote &&
              (g.brutal ? (
                <BrutalBox testID="learn-info" accessibilityLabel={s.pcic.noteLabel} fill={noteOpen ? 'b' : 'paper'} offset={2} boxStyle={styles.infoBtn} onPress={() => setNoteOpenFor(noteOpen ? null : currentItem.id)}>
                  <Text style={[styles.infoBtnText, { color: noteOpen ? g.onB : g.ink }]}>i</Text>
                </BrutalBox>
              ) : (
                <Pressable
                  testID="learn-info"
                  accessibilityRole="button"
                  accessibilityLabel={s.pcic.noteLabel}
                  accessibilityState={{ expanded: noteOpen }}
                  hitSlop={8}
                  onPress={() => setNoteOpenFor(noteOpen ? null : currentItem.id)}
                  style={[styles.infoBtn, { borderColor: colors.tint, backgroundColor: noteOpen ? colors.tint : 'transparent' }]}
                >
                  <Text style={[styles.infoBtnText, { color: noteOpen ? colors.background : colors.tint }]}>i</Text>
                </Pressable>
              ))}
          </View>
          <HuAnswerHint item={currentItem} target={target} answerText={answerText} style={[styles.hintText, { color: colors.tabIconDefault }]} />
          {noteOpen && <CardNote note={currentItem.note} lesson={noteLessonFor(currentItem.noteLesson, target, sourceLang)} image={currentItem.image} colors={colors} />}

          {/* article button row from the Learn tab, ⊘ is the default.
              Addition: on PCIC the chip already shows when it is not a noun, so the
              row appears only for noun/unknown part of speech (lib/articlePicker.ts).
              It appears for the languages with an article set (es, de). */}
          {articleOptionsFor(target).length > 0 &&
            articlePickerApplies(target, currentItem.kind !== 'sentence', answerText) &&
            articleRowAppliesForPos(rowPos) && (
            <View style={styles.articleRow}>
              {([...articleOptionsFor(target), ''] as ArticlePick[]).map((opt) => {
                const active = articlePick === opt;
                if (g.brutal) {
                  return (
                    <BrutalBox
                      key={opt || 'none'}
                      fill={active ? 'a' : 'paper'}
                      offset={2}
                      disabled={!!grade}
                      onPress={() => setArticlePick(active ? '' : opt)}
                      style={grade ? styles.brutalDim : undefined}
                      boxStyle={styles.brutalArticle}
                      accessibilityLabel={opt || 'sin artículo'}
                    >
                      <Text style={[styles.articleChipText, { color: active ? g.onFill : g.ink, fontWeight: '500' }]}>{opt || '⊘'}</Text>
                    </BrutalBox>
                  );
                }
                return (
                  <Pressable
                    key={opt || 'none'}
                    disabled={!!grade}
                    onPress={() => setArticlePick(active ? '' : opt)}
                    style={[
                      styles.articleChip,
                      { backgroundColor: active ? colors.tint : colors.background, opacity: grade ? 0.6 : 1 },
                    ]}
                    accessibilityLabel={opt || 'sin artículo'}
                  >
                    <Text style={[styles.articleChipText, { color: active ? colors.background : colors.text }]}>
                      {opt || '⊘'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {!fieldBesidePrompt && field.row}{!fieldBesidePrompt && field.input}

          {grade && (
            <PcicRevealedAnswer
              colors={colors}
              s={s}
              typedAnswer={typedAnswer}
              grade={grade}
              nextGrade={nextGrade}
              current={current}
              currentItem={currentItem}
              today={srsDay}
              target={target}
              sourceLang={sourceLang}
              onGrade={handleGrade}
            />
          )}
          {grade && !!answerText && (
            <RetypePractice ref={retypeRef} key={`pcic-retype-${retypeKey}`} onPendingChange={setRetypePending} onOpen={() => setRetypeOpenKey(retypeKey)} onFocusField={scrollToRetype} onBlurField={() => setRetypeFocused(false)} rowScroll={rowScroll} colors={colors} answerText={answerText} target={target}
              strictAccents={strictAccents} sentence={currentItem.kind === 'sentence'} />
          )}

          <View style={styles.bottomRow}>
            <Pressable onPress={handleDontLearn} hitSlop={8}>
              <Text style={[styles.dontLearn, { color: colors.tabIconDefault }]}>{s.pcic.dontLearn}</Text>
            </Pressable>
          </View>
        </CardShell>
      </ScrollView>

      {/* After Check, the SAME docked bar (place+size
          unchanged) switches to "Next", its label states the suggested grade;
          the two buttons in the card remain for override. */}
      {!(retypeOpen && retypeFocused && kbHeight > 0 && !retypeChecking) && !(stepAside && !grade) && <DockedAction
        label={grade && nextGrade && !retypeChecking ? s.pcic.next(s.pcic[nextGrade]) : undefined}
        onPress={retypeChecking ? () => retypeRef.current?.check() : grade && nextGrade ? () => handleGrade(nextGrade) : handleCheck}
        tone={grade && !retypeChecking ? 'next' : 'check'}
        color={grade && !retypeChecking ? colors.successFill : undefined}
        brutalFill={grade && nextGrade && !retypeChecking ? (nextGrade === 'good' ? 'b' : 'a') : undefined}
        bottom={dockLift} colors={colors}
        onHeight={setDockH}
      />}
    </KeyboardAvoidingView>
  );
}
