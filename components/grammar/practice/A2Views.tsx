import { useMemo, useState, type ReactNode } from 'react';
import { Animated, Keyboard, Pressable, View } from 'react-native';

import { useRightFill, type RightFill } from '@/components/rightFill';
import AnswerCompare from '@/components/grammar/AnswerCompare';
import Flag from '@/components/grammar/Flag';
import { MarkupText } from '@/components/grammar/practice/a2Text';
import { Feedback } from '@/components/grammar/practice/PracticeViews';
import { usePlacedDrag } from '@/components/grammar/practice/usePlacedDrag';
import { FButton, Hint, SentenceCard, usePracticeActions, usePracticeColors } from '@/components/grammar/practice/parts';
import { Line, Options, TranslationRow, stateOf, styles, type ViewCtx } from '@/components/grammar/practice/viewKit';
import { Text } from '@/components/KText';
import AnswerInput from '@/components/learn/AnswerInput';
import OptionTile from '@/components/OptionTile';
import { t } from '@/lib/i18n';
import { a2CellRight, a2TransformRight, a2TransRight } from '@/lib/grammar/a2Answers';
import { parseMarkup, plainMarkup } from '@/lib/grammar/a2Markup';
import type { A2Cell, A2MatchItem, A2OrderItem, A2PickItem, A2TransformItem, A2TransItem, A2WhyItem } from '@/lib/grammar/a2Practice';
import { orderAnswerRight, shuffledIndexes, textOf, type ExerciseId, type RoundView } from '@/lib/grammar/lessonPractice';
import { tenseInSentence } from '@/lib/grammar/practiceText';
import { findWholeWord } from '@/lib/grammar/whyTarget';
import { hashString } from '@/lib/shuffle';

// The exercise views of the 24 A2 lessons (the same screens as the first practice lesson: PracticeViews.tsx), the categories of
// the lesson instead of the two tenses, the markup of the data (colours, flags, marks) and no gaps. A view owns what the learner is
// doing with ONE item; the round (PracticeRound) owns the queue, the saving and the XP.

const cap = (s: string): string => (s === '' ? s : s[0].toUpperCase() + s.slice(1));

/** The lesson's categories as the views need them. */
function useCats(ctx: ViewCtx) {
  const { marks } = usePracticeColors();
  const a2 = ctx.practice.a2!;
  const name = (i: number): string => (i >= 0 ? textOf(a2.cats[i].name, ctx.contentLang) : '');
  /** The colour of a category, or the lesson's own colour for `-1`. */
  const color = (i: number): string => marks[i >= 0 ? a2.cats[i].color : a2.color];
  /** " So: saber." after an explanation; nothing for an item without a category. */
  const so = (i: number): string => (i >= 0 ? ` ${t().grammar.practice.so(tenseInSentence(name(i), ctx.contentLang))}` : '');
  return { a2, name, color, so };
}

/** The markup line of an item that depends on the country (shown in the feedback). */
function Region({ text }: { text?: string }) {
  const { g } = usePracticeColors();
  if (!text) return null;
  return (
    <Line>
      <MarkupText text={text} color={g.mu} />
    </Line>
  );
}

/** The flags that stand in an option's text (the label itself is plain). */
function FlagRow({ text }: { text: string }) {
  const flags = parseMarkup(text).flatMap((s) => ('flag' in s ? [s.flag] : []));
  if (flags.length === 0) return undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
      {flags.map((c, i) => (
        <Flag key={i} country={c} />
      ))}
    </View>
  );
}

// ---- pick: which category?

export function A2PickView({ item, ctx }: { item: A2PickItem; ctx: ViewCtx }) {
  const { a2, name, color } = useCats(ctx);
  const [sel, setSel] = useState<number | null>(null);
  const [showTr, setShowTr] = useState(false);
  const rule = 'rule' in item;
  // The tiles: the lesson's categories in their own order, or the item's own reasons (options[0] is right) shuffled.
  const reasons = rule ? undefined : item.options;
  const order = useMemo(() => (reasons ? shuffledIndexes(reasons.length, ctx.seed ^ hashString(item.id)) : a2.cats.map((_, k) => k)), [reasons, a2, item.id, ctx.seed]);
  const right = reasons ? 0 : item.cat;
  const label = (k: number): string => (reasons ? textOf(a2.reasons![reasons[k]], ctx.contentLang) : name(k));
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const shown = rule ? textOf(item.rule, ctx.contentLang) : plainMarkup(item.sentence);
  const spoken = rule ? item.example : shown;
  const paint = answered ? color(item.cat) : undefined;
  const choose = (k: number) => {
    if (answered) return;
    setSel(k);
    setShowTr(true);
    ctx.report(k === right, { prompt: shown, given: cap(label(k)), correct: cap(label(right)) }, spoken);
  };
  return (
    <View style={styles.stack}>
      <Hint text={textOf(rule ? a2.askRule : a2.ask, ctx.contentLang)} />
      <SentenceCard>{rule ? <MarkupText text={shown} style={styles.sentence} /> : <MarkupText text={item.sentence} markColor={paint} style={styles.sentence} />}</SentenceCard>
      {rule ? null : <TranslationRow text={textOf(item.tr, ctx.contentLang)} show={showTr} onToggle={() => setShowTr((v) => !v)} />}
      <Options>
        {order.map((k) => (
          <OptionTile key={k} testID={`practice-option-${k}`} style={styles.half} label={cap(label(k))} state={stateOf(answered, k, right, sel)} onPress={() => choose(k)} />
        ))}
      </Options>
      {answered ? (
        <Feedback spoken={spoken} ok={sel === right}>
          {rule ? (
            <>
              <Line>{`${shown}: ${tenseInSentence(name(item.cat), ctx.contentLang)}.`}</Line>
              <Line em>{item.example}</Line>
            </>
          ) : (
            <Line>
              <MarkupText text={textOf(item.why, ctx.contentLang)} markColor={paint} />
              {` ${t().grammar.practice.so(tenseInSentence(label(right), ctx.contentLang))}`}
            </Line>
          )}
          <Region text={item.region} />
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- match: the sentence in the learner's language, four Spanish sentences

export function A2MatchView({ item, ctx }: { item: A2MatchItem; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const { color, so } = useCats(ctx);
  const [sel, setSel] = useState<number | null>(null);
  const order = useMemo(() => shuffledIndexes(item.options.length, ctx.seed ^ hashString(item.id)), [item, ctx.seed]);
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const sentenceOf = (i: number) => item.sentence.replace('___', item.options[i]);
  const prompt = textOf(item.tr, ctx.contentLang);
  const choose = (i: number) => {
    if (answered) return;
    setSel(i);
    ctx.report(i === 0, { prompt, given: sentenceOf(i), correct: sentenceOf(0) }, sentenceOf(0));
  };
  return (
    <View style={styles.stack}>
      <Hint text={t().grammar.a2.matchHint} />
      <SentenceCard>
        <Text style={[styles.sentence, { color: g.text }]}>{prompt}</Text>
      </SentenceCard>
      <View style={styles.opts1}>
        {order.map((i) => (
          <OptionTile key={i} testID={`practice-option-${i}`} label={sentenceOf(i)} state={stateOf(answered, i, 0, sel)} onPress={() => choose(i)} />
        ))}
      </View>
      {answered ? (
        <Feedback spoken={sentenceOf(0)} ok={sel === 0}>
          {sel !== 0 ? <Line>{textOf(item.wrong[sel - 1], ctx.contentLang)}</Line> : null}
          <Line big>
            <MarkupText text={item.sentence.replace('___', `*${item.options[0]}*`)} markColor={color(item.cat)} />
          </Line>
          <Line>
            {textOf(item.why, ctx.contentLang)}
            {so(item.cat)}
          </Line>
          <Region text={item.region} />
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- why: the reason

export function A2WhyView({ item, ctx }: { item: A2WhyItem; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const [sel, setSel] = useState<number | null>(null);
  const [showTr, setShowTr] = useState(false);
  const order = useMemo(() => shuffledIndexes(item.options.length, ctx.seed ^ hashString(item.id)), [item, ctx.seed]);
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const span = findWholeWord(item.sentence, item.target);
  const optText = (i: number) => plainMarkup(textOf(item.options[i].text, ctx.contentLang));
  const choose = (i: number) => {
    if (answered) return;
    setSel(i);
    setShowTr(true);
    ctx.report(i === item.correct, { prompt: `${item.sentence} («${item.target}»)`, given: optText(i), correct: optText(item.correct) }, item.sentence);
  };
  return (
    <View style={styles.stack}>
      <SentenceCard>
        <Text style={[styles.sentence, { color: g.text }]}>
          {span ? (
            <>
              {item.sentence.slice(0, span.start)}
              <Text style={{ backgroundColor: g.b, color: g.onB }}>{item.sentence.slice(span.start, span.end)}</Text>
              {item.sentence.slice(span.end)}
            </>
          ) : (
            item.sentence
          )}
        </Text>
        {showTr ? (
          <Text testID="practice-translation" style={[styles.trText, { color: g.mu }]}>
            {textOf(item.tr, ctx.contentLang)}
          </Text>
        ) : (
          <Pressable testID="practice-f" accessibilityRole="button" onPress={() => setShowTr(true)} style={styles.link}>
            <Text style={{ color: g.text, textDecorationLine: 'underline' }}>{t().grammar.showTranslation}</Text>
          </Pressable>
        )}
      </SentenceCard>
      {item.target ? <Text style={[styles.ask, { color: g.text }]}>{t().grammar.practice.why(item.target)}</Text> : null}
      <View style={styles.opts1}>
        {order.map((i) => (
          <OptionTile
            key={i}
            testID={`practice-option-${i}`}
            label={optText(i)}
            after={FlagRow({ text: textOf(item.options[i].text, ctx.contentLang) })}
            state={stateOf(answered, i, item.correct, sel)}
            onPress={() => choose(i)}
          />
        ))}
      </View>
      {answered ? (
        <Feedback spoken={item.sentence} ok={sel === item.correct}>
          {sel !== item.correct && item.options[sel].wrong ? (
            <Line>
              <MarkupText text={textOf(item.options[sel].wrong, ctx.contentLang)} />
            </Line>
          ) : null}
          {sel === item.correct ? (
            <Line>
              <MarkupText text={textOf(item.options[item.correct].text, ctx.contentLang)} />
            </Line>
          ) : null}
          <Region text={item.region} />
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- order: tiles

export function A2OrderView({ item, ctx }: { item: A2OrderItem; ctx: ViewCtx }) {
  const { g, colors } = usePracticeColors();
  const all = useMemo(() => [...item.accept[0], ...item.extra], [item]);
  const order = useMemo(() => shuffledIndexes(all.length, ctx.seed ^ hashString(item.id)), [all, item, ctx.seed]);
  const right = useRightFill();
  const [placed, setPlaced] = useState<number[]>([]);
  const [res, setRes] = useState<boolean | null>(null);
  const answered = res !== null;
  const { live, pan, dragging, responders } = usePlacedDrag(all.length, setPlaced);
  const model = item.accept[0].join(' ');
  const prompt = textOf(item.tr, ctx.contentLang);
  const check = () => {
    const words = placed.map((i) => all[i]);
    const ok = orderAnswerRight(item, words);
    setRes(ok);
    ctx.report(ok, { prompt, given: words.join(' '), correct: model }, model);
  };
  const actions = usePracticeActions({ answered, hasCheck: true, canCheck: placed.length > 0, onCheck: check, onNext: ctx.next });
  const tile = (i: number, testID: string, onPress: () => void, fill: string, ink: string, extra?: object, won?: RightFill | null) => (
    <Pressable key={testID} testID={testID} accessibilityRole="button" disabled={answered} onPress={onPress} style={[styles.tile, { backgroundColor: fill }, won?.style, extra]}>
      {won?.gradient}
      <Text style={{ color: won ? won.ink : ink, fontWeight: '600', fontSize: 17 }}>{all[i]}</Text>
    </Pressable>
  );
  return (
    <View style={styles.stack}>
      <Hint text={t().grammar.a2.orderHint} />
      <SentenceCard>
        <Text style={[styles.sentence, { fontWeight: '700', color: g.text }]}>{prompt}</Text>
        <View testID="practice-placed" style={[styles.place, { borderColor: g.mu }]}>
          {placed.length === 0 ? <Text style={{ color: g.mu }}>...</Text> : null}
          {placed.map((i, p) => (
            <Animated.View
              key={`practice-placed-${i}`}
              testID={`practice-placed-pos-${p}`}
              onLayout={(e) => { live.frames[p] = e.nativeEvent.layout; }}
              style={dragging === p ? [{ zIndex: 1, elevation: 6 }, { transform: pan.getTranslateTransform() }] : undefined}
              {...(answered ? {} : responders[p]?.panHandlers)}
            >
              {tile(
                i,
                `practice-placed-${i}`,
                () => setPlaced((cur) => cur.filter((x) => x !== i)),
                answered ? (res || all[i] === item.accept[0][p] ? colors.successFill : colors.danger) : g.a,
                answered ? colors.onTint : g.onA,
                answered && !res && all[i] !== item.accept[0][p] ? { opacity: 0.9 } : undefined,
                answered && (res || all[i] === item.accept[0][p]) ? right : null,
              )}
            </Animated.View>
          ))}
        </View>
        <View style={styles.tiles}>
          {order.map((i) =>
            placed.includes(i) ? (
              <View key={`hole-${i}`} testID={`practice-hole-${i}`} style={[styles.tile, styles.hole, { borderColor: g.mu }]}>
                <Text style={{ opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{all[i]}</Text>
              </View>
            ) : (
              tile(i, `practice-tile-${i}`, () => setPlaced((cur) => [...cur, i]), g.a, g.onA)
            ),
          )}
        </View>
      </SentenceCard>
      {answered ? (
        <Feedback spoken={model} ok={res === true}>
          {res ? null : <Line big>{model}</Line>}
          <Region text={item.region} />
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- trans: typed, both directions

export function A2TransView({ item, ctx }: { item: A2TransItem; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const { color, so } = useCats(ctx);
  const s = t();
  const [val, setVal] = useState('');
  const [res, setRes] = useState<boolean | null>(null);
  const toEs = item.dir === 'toEs';
  const typedLang = toEs ? 'es' : ctx.contentLang;
  const answered = res !== null;
  const model = toEs ? plainMarkup(item.model) : textOf(item.model, ctx.contentLang);
  const promptText = toEs ? textOf(item.prompt, ctx.contentLang) : plainMarkup(item.sentence);
  const spoken = toEs ? plainMarkup(item.model) : plainMarkup(item.sentence);
  const paint = color(item.cat);
  const check = () => {
    Keyboard.dismiss();
    const ok = a2TransRight(item, val, ctx.contentLang, ctx.strict);
    setRes(ok);
    ctx.report(ok, { prompt: promptText, given: val.trim() === '' ? null : val.trim(), correct: model }, spoken);
  };
  const actions = usePracticeActions({
    answered,
    hasCheck: true,
    canCheck: val.trim() !== '',
    onCheck: check,
    onNext: ctx.next,
    onMistyped: res === false ? ctx.mistyped : undefined,
  });
  return (
    <View style={styles.stack}>
      <Hint text={toEs ? s.grammar.a2.toEs : s.grammar.a2.fromEs} />
      <SentenceCard>
        {toEs ? (
          <Text style={[styles.sentence, { color: g.text }]}>{promptText}</Text>
        ) : (
          <MarkupText text={item.sentence} markColor={answered ? paint : undefined} style={styles.sentence} />
        )}
      </SentenceCard>
      <AnswerInput
        target={typedLang}
        cardKey={item.id}
        testID="practice-input"
        value={val}
        onChangeText={setVal}
        editable={!answered}
        placeholder={s.card.typeIn(typedLang)}
      />
      {answered ? (
        <Feedback spoken={spoken} ok={res === true}>
          {res ? null : <AnswerCompare typed={val} correct={model} g={g} />}
          <Line big>
            <MarkupText text={toEs ? item.model : item.sentence} markColor={paint} />
          </Line>
          <Line>
            <MarkupText text={textOf(item.why, ctx.contentLang)} markColor={paint} />
            {so(item.cat)}
          </Line>
          <Region text={item.region} />
        </Feedback>
      ) : toEs && !ctx.strict ? (
        <Text style={[styles.acc, { color: g.mu }]}>{s.grammar.accentHint}</Text>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- transform: "Put this in ..."

export function A2TransformView({ item, ctx }: { item: A2TransformItem; ctx: ViewCtx }) {
  const { g, marks } = usePracticeColors();
  const s = t();
  const [val, setVal] = useState('');
  const [res, setRes] = useState<boolean | null>(null);
  const [showTr, setShowTr] = useState(false);
  const answered = res !== null;
  const paint = marks[item.color];
  const model = plainMarkup(item.model);
  const [pre, post = ''] = s.grammar.a2.putIn.split('{to}');
  const check = () => {
    Keyboard.dismiss();
    const ok = a2TransformRight(item, val, ctx.strict);
    setRes(ok);
    ctx.report(ok, { prompt: `${item.sentence} (${textOf(item.to, ctx.contentLang)})`, given: val.trim() === '' ? null : val.trim(), correct: model }, model);
  };
  const actions = usePracticeActions({
    answered,
    hasCheck: true,
    canCheck: val.trim() !== '',
    onCheck: check,
    onNext: ctx.next,
    onMistyped: res === false ? ctx.mistyped : undefined,
  });
  return (
    <View style={styles.stack}>
      <SentenceCard>
        <View style={styles.trRow}>
          <Text style={[styles.sentence, styles.besideF, { color: g.text }]}>{item.sentence}</Text>
          <FButton on={showTr} onPress={() => setShowTr((v) => !v)} />
        </View>
        {showTr ? (
          <Text testID="practice-translation" style={[styles.trText, { color: g.mu }]}>
            {textOf(item.tr, ctx.contentLang)}
          </Text>
        ) : null}
      </SentenceCard>
      <Text testID="practice-ask" style={[styles.ask, { color: g.text }]}>
        {pre}
        <Text style={{ color: paint, fontWeight: '700' }}>{textOf(item.to, ctx.contentLang)}</Text>
        {post}
      </Text>
      <AnswerInput target="es" cardKey={item.id} testID="practice-input" value={val} onChangeText={setVal} editable={!answered} placeholder={s.card.typeIn('es')} />
      {answered ? (
        <Feedback spoken={model} ok={res === true}>
          {res ? null : <AnswerCompare typed={val} correct={model} g={g} />}
          <Line big>
            <MarkupText text={item.model} markColor={paint} />
          </Line>
          <Line>
            <MarkupText text={textOf(item.why, ctx.contentLang)} markColor={paint} />
          </Line>
          <Region text={item.region} />
        </Feedback>
      ) : !ctx.strict ? (
        <Text style={[styles.acc, { color: g.mu }]}>{s.grammar.accentHint}</Text>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- a table cell: the person and the meaning, the typed form

export function A2CellView({ item, ctx }: { item: A2Cell; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const s = t();
  const [val, setVal] = useState('');
  const [res, setRes] = useState<boolean | null>(null);
  const [verbShown, setVerbShown] = useState(false);
  const answered = res !== null;
  const meaning = textOf(item.tr, ctx.contentLang).replace(/___/g, '…');
  const person = textOf(item.person, ctx.contentLang);
  const model = item.accept[0];
  const showVerb = item.verb !== '' && (!!item.showVerb || verbShown || answered);
  const check = () => {
    Keyboard.dismiss();
    const ok = a2CellRight(item, val, ctx.strict);
    setRes(ok);
    ctx.report(ok, { prompt: `${meaning} (${item.verb || plainMarkup(person).trim()})`, given: val.trim() === '' ? null : val.trim(), correct: model }, model, verbShown);
  };
  const actions = usePracticeActions({
    answered,
    hasCheck: true,
    canCheck: val.trim() !== '',
    onCheck: check,
    onNext: ctx.next,
    onMistyped: res === false ? ctx.mistyped : undefined,
  });
  return (
    <View style={styles.stack}>
      <SentenceCard>
        <MarkupText text={person} color={g.mu} style={{ fontSize: 14, textAlign: 'center' }} />
        <Text testID="practice-cell-meaning" style={[styles.sentence, { color: g.text, fontSize: 24, lineHeight: 30, fontWeight: '600' }]}>
          {meaning}
        </Text>
        {showVerb ? (
          <Text testID="practice-cell-verb" style={{ color: g.mu, textAlign: 'center' }}>
            {item.verb}
          </Text>
        ) : item.verb !== '' ? (
          <Pressable testID="practice-cell-show-verb" accessibilityRole="button" onPress={() => setVerbShown(true)} style={styles.link}>
            <Text style={{ color: g.text, textDecorationLine: 'underline' }}>{s.grammar.a2.showVerb}</Text>
          </Pressable>
        ) : null}
      </SentenceCard>
      <AnswerInput target="es" cardKey={item.id} testID="practice-input" value={val} onChangeText={setVal} editable={!answered} placeholder={s.card.typeIn('es')} />
      {answered ? (
        <Feedback spoken={model} ok={res === true}>
          {res ? null : <AnswerCompare typed={val} correct={model} g={g} />}
          <Line big>
            <MarkupText text={item.form} />
          </Line>
        </Feedback>
      ) : !ctx.strict ? (
        <Text style={[styles.acc, { color: g.mu }]}>{s.grammar.accentHint}</Text>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

/** The view of an item of an A2 lesson. */
export function A2ExerciseView({ view, item, ctx }: { view: RoundView; item: unknown; ctx: ViewCtx }): ReactNode {
  switch (view as ExerciseId | 'cell') {
    case 'pick':
      return <A2PickView item={item as A2PickItem} ctx={ctx} />;
    case 'match':
      return <A2MatchView item={item as A2MatchItem} ctx={ctx} />;
    case 'why':
      return <A2WhyView item={item as A2WhyItem} ctx={ctx} />;
    case 'order':
      return <A2OrderView item={item as A2OrderItem} ctx={ctx} />;
    case 'trans':
      return <A2TransView item={item as A2TransItem} ctx={ctx} />;
    case 'transform':
      return <A2TransformView item={item as A2TransformItem} ctx={ctx} />;
    case 'cell':
      return <A2CellView item={item as A2Cell} ctx={ctx} />;
    default:
      return null;
  }
}
