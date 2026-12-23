import { useMemo, useState, type ReactNode } from 'react';
import { Animated, Keyboard, Pressable, View } from 'react-native';

import { useRightFill, type RightFill } from '@/components/rightFill';
import AnswerCompare from '@/components/grammar/AnswerCompare';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { NightSentence } from '@/components/grammar/drill/NightBlank';
import { usePlacedDrag } from '@/components/grammar/practice/usePlacedDrag';
import { FButton, Hint, RichText, SentenceCard, usePracticeActions, usePracticeColors } from '@/components/grammar/practice/parts';
import { Line, Options, So, TranslationRow, hintOf, stateOf, styles, tenseName, type ViewCtx } from '@/components/grammar/practice/viewKit';
import { Text } from '@/components/KText';
import AnswerInput from '@/components/learn/AnswerInput';
import OptionTile from '@/components/OptionTile';
import SpeakButton from '@/components/SpeakButton';
import { t } from '@/lib/i18n';
import { say } from '@/lib/say';
import {
  clozeAnswerRight,
  orderAnswerRight,
  shuffledIndexes,
  textOf,
  transAnswerRight,
  transformAnswerRight,
  type ChoiceItem,
  type ClozePracticeItem,
  type ExerciseId,
  type MatchItem,
  type OrderItem,
  type PickItem,
  type PracticeItem,
  type Tense,
  type TransformPracticeItem,
  type TransItem,
  type WhyPracticeItem,
} from '@/lib/grammar/lessonPractice';
import { plainText, splitTensePlaceholder, tenseInSentence } from '@/lib/grammar/practiceText';
import { findWholeWord } from '@/lib/grammar/whyTarget';
import { hashString } from '@/lib/shuffle';

// The 8 exercise views of the lesson "Preterite or imperfect?". A view owns what the learner is doing with ONE item (the
// tapped option, the typed text, the placed tiles); the round (PracticeRound) owns the queue, the saving and the XP. The
// view reports the answer once (`report`), shows its feedback, and `next` / `mistyped` hand control back to the round.

/** The feedback box with its text lines, and a replay of the right sentence. */
export function Feedback({ ok, spoken, children }: { ok: boolean; spoken: string; children: ReactNode }) {
  return (
    <AnswerFeedbackBox testID="practice-feedback" correct={ok}>
      {children}
      <SpeakButton testID="practice-replay" brutalStyle={{ alignSelf: 'flex-start' }} accessibilityLabel={t().grammar.readAloud} onPress={() => say(spoken, 'es')} />
    </AnswerFeedbackBox>
  );
}

// ---- pick: which tense?

export function PickView({ item, ctx }: { item: PickItem; ctx: ViewCtx }) {
  const { tense } = usePracticeColors();
  const [sel, setSel] = useState<Tense | null>(null);
  const [showTr, setShowTr] = useState(false);
  const rule = 'rule' in item;
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const shown = rule ? textOf(item.rule, ctx.contentLang) : plainText(item.sentence).replace('___', item.form);
  const spoken = rule ? item.example : shown;
  const color = answered ? tense(item.tense) : undefined;
  const choose = (k: Tense) => {
    if (answered) return;
    setSel(k);
    setShowTr(true);
    ctx.report(k === item.tense, { prompt: shown, given: tenseName(ctx, k), correct: tenseName(ctx, item.tense) }, spoken);
  };
  return (
    <View style={styles.stack}>
      <Hint text={hintOf(ctx, 'pick', rule ? 'rule' : 'sentence')} />
      <SentenceCard>
        {rule ? (
          <RichText text={shown} style={styles.sentence} />
        ) : (
          <RichText
            text={item.sentence}
            markColor={color}
            style={styles.sentence}
            blank={<Text style={{ textDecorationLine: 'underline', fontWeight: '700', color }}>{item.form}</Text>}
          />
        )}
      </SentenceCard>
      {rule ? null : <TranslationRow text={textOf(item.tr, ctx.contentLang)} show={showTr} onToggle={() => setShowTr((v) => !v)} />}
      <Options>
        {([0, 1] as Tense[]).map((k) => (
          <OptionTile
            key={k}
            testID={`practice-option-${k}`}
            style={styles.half}
            label={tenseName(ctx, k)}
            state={stateOf(answered, k, item.tense, sel)}
            onPress={() => choose(k)}
          />
        ))}
      </Options>
      {answered ? (
        <Feedback spoken={spoken} ok={sel === item.tense}>
          {rule ? (
            <>
              <Line>{`${shown}: ${tenseInSentence(tenseName(ctx, item.tense), ctx.contentLang)}.`}</Line>
              <Line em>{item.example}</Line>
            </>
          ) : (
            <Line>
              <RichText text={textOf(item.why, ctx.contentLang)} markColor={color} />
              <So ctx={ctx} tense={item.tense} />
            </Line>
          )}
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- choice: the gap

export function ChoiceView({ item, ctx }: { item: ChoiceItem; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const [sel, setSel] = useState<number | null>(null);
  const [showTr, setShowTr] = useState(false);
  const order = useMemo(() => shuffledIndexes(item.options.length, ctx.seed ^ hashString(item.id)), [item, ctx.seed]);
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const [before, after] = item.sentence.split('___');
  const full = item.sentence.replace('___', item.options[item.correct]);
  const choose = (i: number) => {
    if (answered) return;
    setSel(i);
    setShowTr(true);
    ctx.report(i === item.correct, { prompt: item.sentence, given: item.options[i], correct: full }, full);
  };
  return (
    <View style={styles.stack}>
      <SentenceCard>
        <NightSentence g={g} before={before} after={after ?? ''} answered={answered} isCorrect={sel === item.correct} text={sel === null ? undefined : item.options[sel]} />
      </SentenceCard>
      <TranslationRow text={textOf(item.tr, ctx.contentLang)} show={showTr} onToggle={() => setShowTr((v) => !v)} />
      <Options>
        {order.map((i) => (
          <OptionTile
            key={i}
            testID={`practice-option-${i}`}
            style={styles.half}
            label={item.options[i]}
            state={stateOf(answered, i, item.correct, sel)}
            onPress={() => choose(i)}
          />
        ))}
      </Options>
      {answered ? (
        <Feedback spoken={full} ok={sel === item.correct}>
          <Line>{textOf(item.why, ctx.contentLang)}</Line>
          {sel !== item.correct && item.wrong?.[item.options[sel]] ? <Line>{textOf(item.wrong[item.options[sel]], ctx.contentLang)}</Line> : null}
          {(item.examples ?? []).map((e) => (
            <Line key={e} em>
              {e}
            </Line>
          ))}
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- match: the sentence in the learner's language, four Spanish sentences

export function MatchView({ item, ctx }: { item: MatchItem; ctx: ViewCtx }) {
  const { tense, g } = usePracticeColors();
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
      <Hint text={hintOf(ctx, 'match', 'prompt')} />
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
            <RichText text={item.sentence.replace('___', `*${item.options[0]}*`)} markColor={tense(item.tense)} />
          </Line>
          <Line>
            {textOf(item.why, ctx.contentLang)}
            <So ctx={ctx} tense={item.tense} />
          </Line>
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- why: the reason

export function WhyView({ item, ctx }: { item: WhyPracticeItem; ctx: ViewCtx }) {
  const { g } = usePracticeColors();
  const [sel, setSel] = useState<number | null>(null);
  const [showTr, setShowTr] = useState(false);
  const order = useMemo(() => shuffledIndexes(item.options.length, ctx.seed ^ hashString(item.id)), [item, ctx.seed]);
  const answered = sel !== null;
  const actions = usePracticeActions({ answered, hasCheck: false, onNext: ctx.next });
  const span = findWholeWord(item.sentence, item.target);
  const optText = (i: number) => textOf(item.options[i].text, ctx.contentLang);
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
          <OptionTile key={i} testID={`practice-option-${i}`} label={optText(i)} state={stateOf(answered, i, item.correct, sel)} onPress={() => choose(i)} />
        ))}
      </View>
      {answered ? (
        <Feedback spoken={item.sentence} ok={sel === item.correct}>
          {sel !== item.correct && item.options[sel].wrong ? <Line>{textOf(item.options[sel].wrong, ctx.contentLang)}</Line> : null}
          {sel === item.correct ? <Line>{optText(item.correct)}</Line> : null}
        </Feedback>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- trans: typed, both directions

export function TransView({ item, ctx }: { item: TransItem; ctx: ViewCtx }) {
  const { g, tense } = usePracticeColors();
  const s = t();
  const [val, setVal] = useState('');
  const [res, setRes] = useState<boolean | null>(null);
  const toEs = item.dir === 'toEs';
  const typedLang = toEs ? 'es' : ctx.contentLang;
  const answered = res !== null;
  const model = toEs ? plainText(item.model) : textOf(item.model, ctx.contentLang);
  const promptText = toEs ? textOf(item.prompt, ctx.contentLang) : plainText(item.sentence);
  const spoken = toEs ? plainText(item.model) : plainText(item.sentence);
  const check = () => {
    Keyboard.dismiss();
    const ok = transAnswerRight(item, val, ctx.contentLang, ctx.strict);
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
      <Hint text={hintOf(ctx, 'trans', item.dir)} />
      <SentenceCard>
        {toEs ? (
          <Text style={[styles.sentence, { color: g.text }]}>{promptText}</Text>
        ) : (
          <RichText text={item.sentence} markColor={answered ? tense(item.tense) : undefined} style={styles.sentence} />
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
            <RichText text={toEs ? item.model : item.sentence} markColor={tense(item.tense)} />
          </Line>
          <Line>
            {textOf(item.why, ctx.contentLang)}
            <So ctx={ctx} tense={item.tense} />
          </Line>
        </Feedback>
      ) : toEs && !ctx.strict ? (
        <Text style={[styles.acc, { color: g.mu }]}>{s.grammar.accentHint}</Text>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- order: tiles

export function OrderView({ item, ctx }: { item: OrderItem; ctx: ViewCtx }) {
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
      <Hint text={hintOf(ctx, 'order', 'prompt')} />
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
      {answered ? <Feedback spoken={model} ok={res === true}>{res ? null : <Line big>{model}</Line>}</Feedback> : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- opencloze: small inline boxes

type ClozePart = { text: string; gap?: undefined } | { gap: number; text?: undefined };

/** The text as single words: a gap box keeps the punctuation stuck to it and the base verb in brackets after it as one unit. */
function clozeUnits(text: string): ClozePart[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: ClozePart[][] = [];
  let gap = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w.includes('___')) {
      out.push([{ text: w }]);
      continue;
    }
    const [pre, post] = w.split('___');
    const unit: ClozePart[] = [];
    if (pre) unit.push({ text: pre });
    unit.push({ gap: gap++ });
    if (post) unit.push({ text: post });
    if (!post && words[i + 1]?.startsWith('(')) {
      let tail = words[++i];
      while (!/\)[^\w]*$/.test(tail) && i + 1 < words.length) tail += ` ${words[++i]}`;
      unit.push({ text: tail });
    }
    out.push(unit);
  }
  return out;
}

export function ClozeView({ item, ctx }: { item: ClozePracticeItem; ctx: ViewCtx }) {
  const { g, colors } = usePracticeColors();
  const [vals, setVals] = useState<string[]>(() => item.answers.map(() => ''));
  const [res, setRes] = useState<boolean | null>(null);
  const answered = res !== null;
  const pieces = item.text.split('___');
  const filled = (take: (i: number) => string) => pieces.map((p, i) => (i < pieces.length - 1 ? p + take(i) : p)).join('');
  const model = filled((i) => item.answers[i][0]);
  const check = () => {
    Keyboard.dismiss();
    const ok = clozeAnswerRight(item, vals, ctx.strict);
    setRes(ok);
    ctx.report(ok, { prompt: item.text, given: vals.map((v) => v.trim()).join(', '), correct: model }, model);
  };
  const actions = usePracticeActions({
    answered,
    hasCheck: true,
    canCheck: vals.every((v) => v.trim() !== ''),
    onCheck: check,
    onNext: ctx.next,
    onMistyped: res === false ? ctx.mistyped : undefined,
  });
  return (
    <View style={styles.stack}>
      <Hint text={hintOf(ctx, 'opencloze', 'prompt')} />
      <SentenceCard>
        <View style={styles.cloze}>
          {clozeUnits(item.text).map((u, k) => (
            <View key={k} style={styles.clozeUnit}>
              {u.map((part, j) =>
                part.gap === undefined ? (
                  <Text key={j} style={[styles.clozeWord, { color: g.text }]}>
                    {part.text}
                  </Text>
                ) : (
                  <AnswerInput
                    key={j}
                    bare
                    target="es"
                    cardKey={`${item.id}-${part.gap}`}
                    testID={`practice-gap-${part.gap}`}
                    accessibilityLabel={t().mockExam.mockGapLabel(part.gap + 1)}
                    value={vals[part.gap]}
                    onChangeText={(v) => setVals((cur) => cur.map((x, q) => (q === part.gap ? v : x)))}
                    editable={!answered}
                    style={[styles.gap, { color: g.text, borderColor: g.mu, backgroundColor: colors.background }]}
                  />
                ),
              )}
            </View>
          ))}
        </View>
      </SentenceCard>
      {answered ? (
        <Feedback spoken={model} ok={res === true}>
          {res ? null : <AnswerCompare typed={vals.map((v) => v.trim()).join(', ')} correct={item.answers.map((a) => a[0]).join(', ')} g={g} />}
          <Line big>{model}</Line>
          <Line>{textOf(item.why, ctx.contentLang)}</Line>
        </Feedback>
      ) : !ctx.strict ? (
        <Text style={[styles.acc, { color: g.mu }]}>{t().grammar.accentHint}</Text>
      ) : null}
      {actions.inline}
      {actions.spacer}
    </View>
  );
}

// ---- transform: put the sentence in the preterite / the imperfect

export function TransformView({ item, ctx }: { item: TransformPracticeItem; ctx: ViewCtx }) {
  const { g, tense } = usePracticeColors();
  const s = t();
  const [val, setVal] = useState('');
  const [res, setRes] = useState<boolean | null>(null);
  const [showTr, setShowTr] = useState(false);
  const answered = res !== null;
  const color = tense(item.tense);
  const [pre, post] = splitTensePlaceholder(s.grammar.practice.putIn);
  const check = () => {
    Keyboard.dismiss();
    const ok = transformAnswerRight(item, val, ctx.strict);
    setRes(ok);
    ctx.report(ok, { prompt: item.sentence, given: val.trim() === '' ? null : val.trim(), correct: item.accept[0] }, item.accept[0]);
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
          <Text style={[styles.sentence, styles.left, { color: g.text }]}>{item.sentence}</Text>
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
        <Text style={{ color, fontWeight: '700' }}>{tenseInSentence(tenseName(ctx, item.tense), ctx.contentLang)}</Text>
        {post}
      </Text>
      <AnswerInput target="es" cardKey={item.id} testID="practice-input" value={val} onChangeText={setVal} editable={!answered} placeholder={s.card.typeIn('es')} />
      {answered ? (
        <Feedback spoken={item.accept[0]} ok={res === true}>
          {res ? null : <AnswerCompare typed={val} correct={item.accept[0]} g={g} />}
          <Line big>{item.accept[0]}</Line>
          <Line>
            {`${item.from} → `}
            <Text style={{ color, fontWeight: '700' }}>{item.to}</Text>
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

/** The view of an item, by its exercise. */
export function ExerciseView({ exercise, item, ctx }: { exercise: ExerciseId; item: PracticeItem; ctx: ViewCtx }) {
  switch (exercise) {
    case 'pick':
      return <PickView item={item as PickItem} ctx={ctx} />;
    case 'choice':
      return <ChoiceView item={item as ChoiceItem} ctx={ctx} />;
    case 'match':
      return <MatchView item={item as MatchItem} ctx={ctx} />;
    case 'why':
      return <WhyView item={item as WhyPracticeItem} ctx={ctx} />;
    case 'order':
      return <OrderView item={item as OrderItem} ctx={ctx} />;
    case 'trans':
      return <TransView item={item as TransItem} ctx={ctx} />;
    case 'opencloze':
      return <ClozeView item={item as ClozePracticeItem} ctx={ctx} />;
    case 'transform':
      return <TransformView item={item as TransformPracticeItem} ctx={ctx} />;
  }
}

