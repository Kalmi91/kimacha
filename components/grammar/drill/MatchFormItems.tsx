import { useRef, useState } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { type ContentLang, type FormItem, type LessonBlock, type MatchItem } from '@/lib/grammar/lessonTypes';
import { formTenseCue } from '@/lib/grammar/formTenseCue';
import { starSegments } from '@/lib/grammar/starSegments';
import { speak } from '@/lib/speech';
import { say } from '@/lib/say';
import SpeakButton from '@/components/SpeakButton';
import { speechLang } from '@/lib/languages';
import type { GrammarTopicData } from '@/lib/games/content';
import { pickMatchDistractors } from '@/lib/grammar/matchDistractors';
import { huPairTexts } from '@/lib/grammar/huPairs';
import { isFormAnswerRight } from '@/lib/grammar/typedAnswer';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { bestOn } from '@/constants/Skins';
import { hashString, shuffleNoFixedPoints } from '@/lib/shuffle';
import { useDockedAction } from '@/components/learn/DockSlot';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import AnswerInput from '@/components/learn/AnswerInput';
import LessonBody from '@/components/grammar/LessonBody';
import { BrutalBox, softTitleStyle } from '@/components/grammar/Brutal';
import AnswerCompare from '@/components/grammar/AnswerCompare';
import MistypedButton, { mistypedDock } from '@/components/grammar/MistypedButton';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { useRightFill } from '@/components/rightFill';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalInkButton, TenseBadge } from '@/components/grammar/drill/shared';
import { styles } from '@/components/grammar/GrammarDrill.styles';
import { GlossRuns } from '@/components/grammar/LessonGloss';
import FormPrompt from '@/components/grammar/FormPrompt';

// matching. The left column (English) stays in authored order,
// the right column (Spanish) uses a seeded shuffle so the test stays deterministic
// (seed computed from item.id, not Date.now()).
export function MatchDrillItem({
  item,
  lesson,
  contentLang,
  learnedLang,
  huText,
  colors,
  s,
  onDone,
}: {
  item: MatchItem;
  // source of the unmatched extras (one per side); without it the item has none.
  lesson?: GrammarTopicData;
  contentLang?: string;
  learnedLang: string;
  // the lesson's Hungarian sidecar (pair `en` text -> Hungarian): a Hungarian speaker's source column.
  huText?: Readonly<Record<string, string>> | null;
  colors: (typeof Colors)['light'];
  s: ReturnType<typeof t>;
  // the second argument is the number of right pairs (one mistake = one pair lost).
  onDone: (correct: boolean, correctUnits?: number) => void;
}) {
  // A Hungarian speaker gets the source column in Hungarian, but only when every pair of the item has a Hungarian text
  // (a half-Hungarian column would mix languages); otherwise the item keeps its own Spanish/English columns.
  const huMap = contentLang === 'hu' && huPairTexts(item, huText) ? huText : null;
  const sourceOf = (p: MatchItem['pairs'][number]) => (huMap ? (huMap[p.en] ?? '') : learnedLang === 'en' ? p.es : p.en);
  const [extra] = useState(() =>
    pickMatchDistractors(
      item,
      lesson,
      contentLang ?? 'es',
      sourceOf,
      (p) => (learnedLang === 'en' ? p.en : p.es)
    )
  );
  const n = item.pairs.length;
  // index n = the extra element (left and right), which belongs to no pair.
  const [rightOrder] = useState(() => shuffleNoFixedPoints(n + (extra ? 1 : 0), hashString(item.id)));
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  // the right column can be picked first too (position in the shuffled column)
  const [selectedRight, setSelectedRight] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [wrongPair, setWrongPair] = useState<{ left: number; right: number } | null>(null);
  const [hadWrong, setHadWrong] = useState(false);
  // matching earns partial credit: the pair that had a wrong tap loses
  // (a pair once, however many times it was missed), the rest count.
  const [errLefts, setErrLefts] = useState<Set<number>>(new Set());
  const g = useGrammarColors();
  // `pairs` {es, en} are literally Spanish/English; the right column is the LEARNED language
  // (English in the es→en direction), the left one is the other.
  const leftText = sourceOf;
  const rightText = (p: MatchItem['pairs'][number]) => (learnedLang === 'en' ? p.en : p.es);
  const leftAt = (li: number) => (li === n ? extra!.left : leftText(item.pairs[li]));
  const rightAt = (id: number) => (id === n ? extra!.right : rightText(item.pairs[id]));
  // the extra sits at a fixed, item.id-based place, not always at the bottom.
  const leftIds = Array.from({ length: n }, (_, i) => i);
  if (extra) leftIds.splice(hashString(`${item.id}:extra`) % (n + 1), 0, n);

  const done = matched.size === n;
  const lostPairs = [...errLefts].filter((li) => li < n).length;
  // a solved pair is the success colour (the same token as the AnswerFeedbackBox's right answer), the selected tile the accent.
  // The four looks: a matched tile is a right-answer tile (rightFill).
  const right = useRightFill();
  const success = g.extra?.success ?? colors.success;
  const onSuccess = right ? right.ink : bestOn(success, [g.ink, g.bg]);
  // Next is a bar docked at the bottom (DockSlot), as everywhere; without a host the item draws the inline button.
  const { docked, padBottom } = useDockedAction(
    done ? { tone: 'next', testID: 'grammar-next', onPress: () => onDone(!hadWrong, n - lostPairs) } : null
  );

  // a pair attempt: one left cell and one right cell, whichever side was picked first (FB760).
  const attempt = (left: number, pos: number) => {
    const pairId = rightOrder[pos];
    if (left === pairId && pairId < n) {
      const next = new Set(matched);
      next.add(pairId);
      setMatched(next);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);
    } else {
      setWrongPair({ left, right: pos });
      setHadWrong(true);
      setErrLefts((prev) => new Set(prev).add(left));
      setSelectedLeft(null);
      setSelectedRight(null);
    }
  };

  const pressLeft = (li: number) => {
    if (matched.has(li) || done) return;
    if (selectedRight !== null) {
      attempt(li, selectedRight);
      return;
    }
    setWrongPair(null);
    setSelectedLeft(li);
  };

  const pressRight = (pos: number) => {
    if (done) return;
    if (matched.has(rightOrder[pos])) return;
    if (selectedLeft !== null) {
      attempt(selectedLeft, pos);
      return;
    }
    setWrongPair(null);
    setSelectedRight(pos);
  };

  // brutalist matching: cell = box, matched = fill + tick,
  // selected = b fill, wrong = dashed border, faded.
  if (g.brutal) {
    const cell = (
      key: string,
      testID: string,
      text: string,
      state: 'matched' | 'selected' | 'wrong' | 'idle',
      onPress: () => void
    ) => (
      <BrutalBox
        key={key}
        testID={testID}
        fill={state === 'selected' ? 'b' : 'paper'}
        dashed={state === 'wrong'}
        style={state === 'wrong' ? styles.brutalDim : undefined}
        boxStyle={[styles.brutalMatchInner, state === 'matched' ? (right?.style ?? { backgroundColor: success }) : null]}
        onPress={onPress}
        disabled={state === 'matched'}
      >
        {state === 'matched' ? right?.gradient : null}
        <Text style={[styles.matchCellText, { color: state === 'matched' ? onSuccess : state === 'selected' ? g.onB : g.ink }]}>{text}</Text>
        {state === 'matched' ? <Text style={[styles.matchCellText, { color: onSuccess }]}> ✓</Text> : null}
      </BrutalBox>
    );
    return (
      <View style={styles.matchBody}>
        <Text style={[styles.brutalHint, { color: g.mu }, softTitleStyle(g)]}>{s.grammar.matchHint}</Text>
        {extra ? <Text testID="match-extra-hint" style={[styles.brutalHint, { color: g.mu }, softTitleStyle(g)]}>{s.grammar.matchExtraHint}</Text> : null}
        <View style={styles.matchColumns}>
          <View style={styles.matchColumn}>
            {leftIds.map((li) =>
              cell(
                `l${li}`,
                `match-left-${li}`,
                leftAt(li),
                matched.has(li) ? 'matched' : wrongPair?.left === li ? 'wrong' : selectedLeft === li ? 'selected' : 'idle',
                () => pressLeft(li)
              )
            )}
          </View>
          <View style={styles.matchColumn}>
            {rightOrder.map((pairId, pos) =>
              cell(
                `r${pos}`,
                `match-right-${pos}`,
                rightAt(pairId),
                matched.has(pairId) ? 'matched' : wrongPair?.right === pos ? 'wrong' : selectedRight === pos ? 'selected' : 'idle',
                () => pressRight(pos)
              )
            )}
          </View>
        </View>
        {done ? (
          <>
            <AnswerFeedbackBox correct={!hadWrong} badgeLabel={hadWrong ? s.games.wrongFeedback : s.games.correctFeedback} style={styles.brutalFeedback} />
            {docked ? null : <BrutalInkButton g={g} testID="grammar-next" label={s.grammar.nextArrow} onPress={() => onDone(!hadWrong, n - lostPairs)} />}
          </>
        ) : null}
        {docked ? <View style={{ height: padBottom }} /> : null}
      </View>
    );
  }

  return (
    <View style={styles.matchBody}>
      <Text style={[styles.hint, { color: colors.tabIconDefault }]}>{s.grammar.matchHint}</Text>
      {extra ? <Text testID="match-extra-hint" style={[styles.hint, { color: colors.tabIconDefault }]}>{s.grammar.matchExtraHint}</Text> : null}
      <View style={styles.matchColumns}>
        <View style={styles.matchColumn}>
          {leftIds.map((li) => {
            const isMatched = matched.has(li);
            const isSelected = selectedLeft === li;
            const isWrong = wrongPair?.left === li;
            const bg = isMatched ? success + '22' : isWrong ? '#EF444422' : isSelected ? colors.tint + '22' : colors.card;
            const border = isMatched ? success : isWrong ? '#EF4444' : isSelected ? colors.tint : colors.tabIconDefault;
            return (
              <Pressable
                key={li}
                testID={`match-left-${li}`}
                style={[styles.matchCell, { backgroundColor: bg, borderColor: border }]}
                onPress={() => pressLeft(li)}
                disabled={isMatched}
              >
                <Text style={[styles.matchCellText, { color: colors.text }]}>{leftAt(li)}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.matchColumn}>
          {rightOrder.map((pairId, pos) => {
            const isMatched = matched.has(pairId);
            const isWrong = wrongPair?.right === pos;
            const isSelected = selectedRight === pos;
            const bg = isMatched ? success + '22' : isWrong ? '#EF444422' : isSelected ? colors.tint + '22' : colors.card;
            const border = isMatched ? success : isWrong ? '#EF4444' : isSelected ? colors.tint : colors.tabIconDefault;
            return (
              <Pressable
                key={pos}
                testID={`match-right-${pos}`}
                style={[styles.matchCell, { backgroundColor: bg, borderColor: border }]}
                onPress={() => pressRight(pos)}
                disabled={isMatched}
              >
                <Text style={[styles.matchCellText, { color: colors.text }]}>{rightAt(pairId)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {done ? (
        <AnswerFeedbackBox correct={!hadWrong} badgeLabel={hadWrong ? s.games.wrongFeedback : s.games.correctFeedback} style={styles.explainCard}>
          {docked ? null : (
            <Pressable testID="grammar-next" style={[styles.btn, { backgroundColor: colors.tint, marginTop: 12 }]} onPress={() => onDone(!hadWrong, n - lostPairs)}>
              <Text style={[styles.btnText, { color: colors.onTint }]}>{s.games.understood}</Text>
            </Pressable>
          )}
        </AnswerFeedbackBox>
      ) : null}
      {docked ? <View style={{ height: padBottom }} /> : null}
    </View>
  );
}

// FB753: the example sentences of a form item, one per line, the `*starred*` part bold in the accent colour.
// Without `accent` (the brutal skin, whose accents are fills, not text colours) the part is ink, heavier and underlined.
function FormExamples({ examples, textColor, accent }: { examples: string[]; textColor: string; accent?: string }) {
  return (
    <View testID="form-examples">
      {examples.map((ex, i) => (
        <Text key={i} testID={`form-example-${i}`} style={[styles.example, { color: textColor }]}>
          {starSegments(ex).map((seg, j) => (seg.bold ? <Text key={j} style={accent ? { color: accent, fontWeight: '700' } : { color: textColor, fontWeight: '900', textDecorationLine: 'underline' }}><GlossRuns keepColor text={seg.text} /></Text> : <GlossRuns key={j} text={seg.text} />))}
        </Text>
      ))}
    </View>
  );
}

// inflection drill. The table is a collapsed hint (LessonBody
// renders the SAME table block), not the answer.
export function FormDrillItem({
  item,
  table,
  contentLang,
  learnedLang,
  strictAccents = false,
  colors,
  s,
  onDone,
}: {
  item: FormItem;
  table: Extract<LessonBlock, { kind: 'table' }> | undefined;
  contentLang: ContentLang;
  learnedLang: string;
  /** The Settings accent switch: for German it decides whether the typewriter digraphs (ae, oe, ue, ss) still count; the dots never come off. */
  strictAccents?: boolean;
  colors: (typeof Colors)['light'];
  s: ReturnType<typeof t>;
  onDone: (correct: boolean, given?: string) => void;
}) {
  const [tableOpen, setTableOpen] = useState(false);
  // the question label ("Sustantivo") is Spanish, while the hint table's column header
  // is in the UI language ("Noun"), so the learner could not find it in the table. If the header
  // differs in another language, the table's name is given in parentheses next to the label.
  const headerCell = table?.header.find((h) => h.es === item.verb);
  const localizedVerb = headerCell ? (headerCell[contentLang] ?? headerCell.en) : undefined;
  const verbLabel = localizedVerb && localizedVerb !== item.verb ? `${item.verb} (${localizedVerb})` : item.verb;
  // FB700 + FB705: which tense is asked, in everyday words, plus a sample sentence with a time adverb
  const cue = formTenseCue(item, (l) => l[contentLang] ?? l.en);
  const [value, setValue] = useState('');
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(false);
  const g = useGrammarColors();
  // the keyboard opens by itself, with the word card's single delayed focus (plain autoFocus left Gboard up with a dead field)
  const inputRef = useRef<TextInput>(null);
  useFocusOnNewCard(inputRef, true, item.id);

  const check = () => {
    Keyboard.dismiss();
    const ok = isFormAnswerRight(value, item, learnedLang, strictAccents);
    if (!ok) rejectedAnswerLog.append({ at: Date.now(), where: 'form', itemId: item.id, typed: value, expected: [item.answer, ...(item.accept ?? [])].join(' | '), lang: learnedLang, strictAccents });
    setCorrect(ok);
    setChecked(true);
    // the correct form is spoken after Check, after right and wrong answers alike, as on the
    // word card; the 🔊 is the same SpeakButton as there; the transform item already did this.
    say(item.answer, learnedLang);
  };

  // Check (and then Next) is a bar docked above the keyboard, as on the word card (DockSlot).
  const { docked, padBottom } = useDockedAction(
    checked
      ? { tone: 'next', testID: 'grammar-next', onPress: () => onDone(correct, value), secondary: mistypedDock(!correct, () => onDone(true)) }
      : tableOpen
        ? null
        : { tone: 'check', testID: 'formCheck', disabled: value.trim() === '', onPress: check }
  );

  // brutalist inflection drill: the prompt in a box, the input field has a 2.5 px ink
  // border, corner 0; dashed border after a wrong answer; b-filled feedback.
  if (g.brutal) {
    return (
      <View style={styles.formBody}>
        {item.tense ? <TenseBadge tense={item.tense} colors={colors} /> : null}
        {table ? (
          <>
            <Pressable onPress={() => setTableOpen((v) => !v)} hitSlop={8}>
              <Text style={[styles.moreToggle, styles.brutalUnderline, { color: g.ink }, softTitleStyle(g)]}>
                {tableOpen ? `▾ ${s.grammar.showTable}` : `▸ ${s.grammar.showTable}`}
              </Text>
            </Pressable>
            {tableOpen ? <LessonBody blocks={[table]} contentLang={contentLang} learnedLang={learnedLang} /> : null}
          </>
        ) : null}

        <Text style={[styles.brutalHint, { color: g.mu }, softTitleStyle(g)]}>{s.grammar.formHint}</Text>
        {cue ? (
          <Text testID="form-tense-cue" style={[styles.brutalHint, { color: g.ink }, softTitleStyle(g)]}>
            {cue.label}
            {'\n'}
            {cue.sentence}
          </Text>
        ) : null}
        <BrutalBox boxStyle={styles.brutalSentenceBox}>
          <FormPrompt term={item.verb} label={verbLabel} person={item.person} contentLang={contentLang} style={[styles.formPrompt, { color: g.ink }]} color={g.mu} />
        </BrutalBox>
        <BrutalBox dashed={checked && !correct} style={checked && !correct ? styles.brutalDim : undefined} boxStyle={styles.brutalInputBox}>
          <AnswerInput
            bare
            target={learnedLang}
            cardKey="formInput"
            inputRef={inputRef}
            testID="formInput"
            style={[styles.brutalInput, { color: g.ink }]}
            value={value}
            onChangeText={setValue}
            editable={!checked}
            placeholder={s.card.typeIn(learnedLang)}
            placeholderTextColor={g.mu}
          />
        </BrutalBox>
        {!checked ? (
          docked ? null : <BrutalInkButton g={g} testID="formCheck" label={s.grammar.check} onPress={check} />
        ) : (
          <>
            <AnswerFeedbackBox correct={correct} badgeLabel={correct ? s.games.correctFeedback : s.games.wrongFeedback} style={styles.brutalFeedback}>
              {!correct ? <AnswerCompare typed={value} correct={item.answer} g={g} /> : null}
              {item.examples?.length ? <FormExamples examples={item.examples} textColor={g.ink} /> : null}
            </AnswerFeedbackBox>
            <SpeakButton testID="form-speak" onPress={() => speak(item.answer, speechLang(learnedLang))} brutalStyle={styles.formSpeakBrutal} />
            {!correct && !docked ? <MistypedButton onPress={() => onDone(true)} /> : null}
            {docked ? null : <BrutalInkButton g={g} testID="grammar-next" label={s.grammar.nextArrow} onPress={() => onDone(correct, value)} />}
          </>
        )}
        {docked ? <View style={{ height: padBottom }} /> : null}
      </View>
    );
  }

  return (
    <View style={styles.formBody}>
      {item.tense ? <TenseBadge tense={item.tense} colors={colors} /> : null}
      {table ? (
        <>
          <Pressable onPress={() => setTableOpen((v) => !v)} hitSlop={8}>
            <Text style={[styles.moreToggle, { color: colors.tintText }]}>
              {tableOpen ? `▾ ${s.grammar.showTable}` : `▸ ${s.grammar.showTable}`}
            </Text>
          </Pressable>
          {tableOpen ? <LessonBody blocks={[table]} contentLang={contentLang} learnedLang={learnedLang} /> : null}
        </>
      ) : null}

      <Text style={[styles.hint, { color: colors.tabIconDefault }]}>{s.grammar.formHint}</Text>
      {cue ? (
        <Text testID="form-tense-cue" style={[styles.hint, { color: colors.text }]}>
          {cue.label}
          {'\n'}
          {cue.sentence}
        </Text>
      ) : null}
      <FormPrompt term={item.verb} label={verbLabel} person={item.person} contentLang={contentLang} style={[styles.formPrompt, { color: colors.text }]} color={colors.tabIconDefault} />
      <AnswerInput
        bare
        target={learnedLang}
        cardKey="formInput"
        inputRef={inputRef}
        testID="formInput"
        style={[styles.formInput, { color: colors.text, borderColor: colors.tabIconDefault }]}
        value={value}
        onChangeText={setValue}
        editable={!checked}
        placeholder={s.card.typeIn(learnedLang)}
        placeholderTextColor={colors.tabIconDefault}
      />
      {!checked ? (
        docked ? null : (
          <Pressable testID="formCheck" style={[styles.btn, { backgroundColor: colors.tint }]} onPress={check}>
            <Text style={[styles.btnText, { color: colors.onTint }]}>{s.grammar.check}</Text>
          </Pressable>
        )
      ) : (
        <AnswerFeedbackBox correct={correct} badgeLabel={correct ? s.games.correctFeedback : s.games.wrongFeedback} style={styles.explainCard}>
          {!correct ? <AnswerCompare typed={value} correct={item.answer} g={g} /> : null}
          {item.examples?.length ? <FormExamples examples={item.examples} textColor={colors.text} accent={colors.tint} /> : null}
          <SpeakButton testID="form-speak" onPress={() => say(item.answer, learnedLang)} style={styles.formSpeak} iconStyle={styles.formSpeakIcon} />
          {!correct && !docked ? <MistypedButton onPress={() => onDone(true)} /> : null}
          {docked ? null : (
            <Pressable testID="grammar-next" style={[styles.btn, { backgroundColor: colors.tint, marginTop: 12 }]} onPress={() => onDone(correct, value)}>
              <Text style={[styles.btnText, { color: colors.onTint }]}>{s.games.understood}</Text>
            </Pressable>
          )}
        </AnswerFeedbackBox>
      )}
      {docked ? <View style={{ height: padBottom }} /> : null}
    </View>
  );
}
