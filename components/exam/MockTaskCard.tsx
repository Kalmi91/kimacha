import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { GlossaryEntry } from '@/lib/exam/mock/glossary';
import { countWords } from '@/lib/exam/mock/score';
import { DEFAULT_PLAYS, isAuthoredKindTask, type MockTarget, type MockTask, type MockTaskAnswer } from '@/lib/exam/mock/types';
import { t } from '@/lib/i18n';
import { speechLang } from '@/lib/languages';
import { speakSequence, stop as stopSpeaking } from '@/lib/speech';
import { useTheme } from '@/lib/ThemeContext';
import OptionTile from '@/components/OptionTile';
import SpeakButton from '@/components/SpeakButton';
import ClipsMcTask from './mock/ClipsMcTask';
import ClozeTask from './mock/ClozeTask';
import EssayTask from './mock/EssayTask';
import GappedTextTask from './mock/GappedTextTask';
import MatchPoolTask from './mock/MatchPoolTask';
import PassageMcTask from './mock/PassageMcTask';
import PickStatementsTask from './mock/PickStatementsTask';
import SpeakingTask from './mock/SpeakingTask';
import TransformTask from './mock/TransformTask';

import { softCaseStyle } from '@/components/grammar/Brutal';
import { useGrammarColors } from '@/lib/grammarColors';
import AnswerInput from '@/components/learn/AnswerInput';
// one mock-exam task on screen. The structure of the old (4afeb8c^) components/exam/ExamTaskCard.tsx:
// the instruction in the TARGET language, as on a real paper (a short help in the interface
// language under it), then the items. Nothing says whether an answer is right: that only comes out
// at the end of the exam. An unknown word gets a glossary entry, opened by tapping. For a recording
// task the number of plays is the task's (default: 2; the first part of English A1 once).

type Props = {
  task: MockTask;
  answer: MockTaskAnswer;
  onAnswer: (key: string, value: string | number | boolean | null) => void;
  /** The learned language (the language of the read-aloud). */
  target: MockTarget;
  /** False if the device has no voice for the learned language: then the text is shown. */
  canSpeak: boolean;
  glossary: GlossaryEntry[];
  /** Speaking only: the choice id of the task this one `follows` (the screen resolves it from the answers). */
  inheritedChoice?: string;
  /** Speaking only: true while the preparation time runs, so the paper's clock stands still. */
  onHoldClock?: (hold: boolean) => void;
  /** Speaking only: the screen's next-task action (the last step of the task calls it) and whether this is the paper's last task. */
  onNextTask?: () => void;
  lastTask?: boolean;
  /** Speaking only: scroll the screen's scroller so that this y (from the top of the card) is at the top of the visible area. */
  onScrollTo?: (y: number) => void;
};

export default function MockTaskCard({ task, answer, onAnswer, target, canSpeak, glossary, inheritedChoice, onHoldClock, onNextTask, lastTask, onScrollTo }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().mockExam;

  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const playingRef = useRef(false);

  // The screen rebuilds the card with key={task.id}, so a new task starts with zero plays; when the
  // card disappears, a recording that is still playing stops.
  useEffect(() => {
    return () => {
      playingRef.current = false;
      stopSpeaking();
    };
  }, []);

  // The authored B1-C1 kinds have a component of their own each (components/exam/mock); this card only hands the task over.
  if (isAuthoredKindTask(task)) {
    const props = { answer, onAnswer, target, canSpeak, glossary };
    switch (task.kind) {
      case 'passage_mc':
        return <PassageMcTask task={task} {...props} />;
      case 'clips_mc':
        return <ClipsMcTask task={task} {...props} />;
      case 'match_pool':
        return <MatchPoolTask task={task} {...props} />;
      case 'gapped_text':
        return <GappedTextTask task={task} {...props} />;
      case 'cloze':
        return <ClozeTask task={task} {...props} />;
      case 'pick_statements':
        return <PickStatementsTask task={task} {...props} />;
      case 'transform':
        return <TransformTask task={task} {...props} />;
      case 'essay':
        return <EssayTask task={task} {...props} />;
      case 'speaking':
        return <SpeakingTask task={task} {...props} inheritedChoice={inheritedChoice} onHoldClock={onHoldClock} onNextTask={onNextTask} lastTask={lastTask} onScrollTo={onScrollTo} />;
    }
  }

  const audioLines = 'audio' in task && task.audio ? task.audio : [];
  const isListening = audioLines.length > 0;
  const maxPlays = 'plays' in task && typeof task.plays === 'number' ? task.plays : DEFAULT_PLAYS;
  // The listening gap task gets separate help (the text of the gaps is visible, the sentences are spoken).
  // The authored A1 reading (a question per text, Spanish signs) has its own help; the generated tasks keep the translation help.
  const hintKey =
    task.kind === 'gap_type' && audioLines.length > 0
      ? 'listen_fill'
      : task.kind === 'read_mc' && task.passages.some((p) => p.question)
        ? 'read_mc_q'
        : task.kind === 'match' && task.optionsInTarget
          ? 'match_text'
          : task.kind === 'listen_match' && task.optionsInTarget
            ? 'listen_place'
            : task.kind === 'form_fill' && task.message
              ? 'form_fill_text'
              : (task.kind === 'listen_mc' || task.kind === 'listen_dialogue') && task.prompts
                ? (`${task.kind}_q` as const)
                : task.kind;
  const isDialogue = task.kind === 'listen_dialogue';

  const playAudio = () => {
    // While the recording plays, the button is mute (a double tap must not use up two listens).
    if (playingRef.current || plays >= maxPlays || audioLines.length === 0) return;
    playingRef.current = true;
    setPlaying(true);
    setAudioFailed(false);
    setPlays((p) => p + 1);
    stopSpeaking();
    const release = () => {
      playingRef.current = false;
      setPlaying(false);
    };
    // One read-aloud per line, one after the other; in a dialogue speaker A (even lines) has the female voice
    // of the better voice and speaker B (odd lines) the male one, B also in a deeper phone voice.
    speakSequence(
      audioLines.map((line, i) => ({
        text: line,
        locale: speechLang(target),
        ...(isDialogue ? { gender: i % 2 === 1 ? ('m' as const) : ('f' as const), strict: true } : {}),
        ...(isDialogue && i % 2 === 1 ? { pitch: 0.8 } : {}),
      })),
      release,
      release,
      () => {
        setAudioFailed(true);
        setPlays((p) => Math.max(0, p - 1));
        release();
      },
    );
  };

  const optionRow = (options: string[], picked: unknown, onPick: (i: number) => void, id: string) => (
    <View style={styles.options}>
      {options.map((opt, i) => {
        return (
          <OptionTile
            key={`${i}-${opt}`}
            testID={`mock-option-${id}-${i}`}
            letter={String.fromCharCode(65 + i)}
            label={opt}
            state={picked === i ? 'selected' : 'idle'}
            onPress={() => onPick(i)}
          />
        );
      })}
    </View>
  );

  const box = (children: ReactNode) => <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>{children}</View>;

  // The reading text: a tinted left bar, the page background and a "Text N" label, so it cannot be mistaken for an answer option
  // (the options are rounded card-coloured rows with a letter).
  const textBox = (label: string, children: ReactNode) => (
    <View
      testID="mock-text-box"
      style={[styles.box, styles.textBox, { backgroundColor: colors.background, borderColor: colors.border, borderLeftColor: colors.tint }]}
    >
      <Text style={[styles.textLabel, { color: colors.tintText }, softCaseStyle(g)]}>{label}</Text>
      {children}
    </View>
  );

  return (
    <View style={styles.wrap}>
      <Text testID="mock-instruction" style={[styles.instruction, { color: colors.tintText }]}>
        {task.instruction}
      </Text>
      <Text style={[styles.hint, { color: colors.textMuted }]}>{s.hint[hintKey]}</Text>

      {isListening && (
        <View style={[styles.audioBox, { borderColor: colors.border, backgroundColor: colors.card }]}>
          {canSpeak ? (
            <>
              <SpeakButton
                testID="mock-play"
                playing={playing}
                label={playing ? t().audio.playing : s.play}
                onPress={playAudio}
                disabled={playing || plays >= maxPlays}
                style={[styles.playBtn, styles.playRow, { backgroundColor: plays >= maxPlays ? colors.border : colors.tint }]}
                iconStyle={[styles.playText, { color: colors.onTint }]}
                labelStyle={[styles.playText, { color: colors.onTint }]}
              />
              <Text testID="mock-plays-left" style={[styles.small, { color: colors.textMuted }]}>
                {s.playsLeft(Math.max(0, maxPlays - plays))}
              </Text>
            </>
          ) : null}
          {(!canSpeak || audioFailed) && (
            <>
              {!canSpeak && <Text style={[styles.body, { color: colors.warningText }]}>{s.noVoice}</Text>}
              <Pressable testID="mock-transcript-toggle" accessibilityRole="button" style={styles.linkBox} onPress={() => setShowTranscript((v) => !v)}>
                <Text style={[styles.link, { color: colors.tintText }]}>{showTranscript ? s.hideTranscript : s.showTranscript}</Text>
              </Pressable>
            </>
          )}
          {showTranscript && (
            <Text testID="mock-transcript" style={[styles.small, { color: colors.textMuted }]}>
              {(isDialogue ? audioLines.map((line, i) => `${i % 2 === 0 ? s.speakerA : s.speakerB}: ${line}`) : audioLines).join('\n')}
            </Text>
          )}
        </View>
      )}

      {task.kind === 'read_mc' &&
        task.passages.map((p, i) => (
          <View key={`p-${i}`} style={styles.item}>
            {textBox(s.mockClipText(i + 1), <Text style={[styles.body, { color: colors.text }]}>{p.text}</Text>)}
            <Text style={[styles.question, { color: colors.text }]}>
              {i + 1}. {p.question ?? s.whatSays}
            </Text>
            {optionRow(p.options, answer[String(i)], (idx) => onAnswer(String(i), idx), `r${i}`)}
          </View>
        ))}

      {(task.kind === 'listen_mc' || task.kind === 'listen_dialogue') &&
        task.questions.map((q, i) => (
          <View key={`q-${i}`} style={styles.item}>
            <Text style={[styles.question, { color: colors.text }]}>
              {i + 1}. {task.prompts?.[i] ?? (task.kind === 'listen_dialogue' ? s.lineQuestion(i + 1) : s.whatHeard)}
            </Text>
            {optionRow(q.options, answer[String(i)], (idx) => onAnswer(String(i), idx), `l${i}`)}
          </View>
        ))}

      {task.kind === 'true_false' && (
        <>
          {textBox(s.mockClipText(1), <Text style={[styles.body, { color: colors.text }]}>{task.text}</Text>)}
          {task.statements.map((st, i) => {
            const given = answer[String(i)];
            return (
              <View key={`st-${i}`} style={styles.item}>
                <Text style={[styles.question, { color: colors.text }]}>
                  {i + 1}. {st.s}
                </Text>
                <View style={styles.tfRow}>
                  {[true, false].map((value) => {
                    const on = given === value;
                    return (
                      <Pressable
                        key={String(value)}
                        testID={`mock-tf-${i}-${value}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => onAnswer(String(i), value)}
                        style={[styles.tfBtn, { backgroundColor: on ? colors.tint : colors.card, borderColor: on ? colors.tint : colors.border }]}
                      >
                        <Text style={[styles.tfText, { color: on ? colors.onTint : colors.text }]}>
                          {value ? `✓ ${s.true_}` : `✗ ${s.false_}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </>
      )}

      {task.kind === 'gap_mc' &&
        task.gaps.map((g, i) => (
          <View key={`g-${i}`} style={styles.item}>
            {box(
              <Text style={[styles.body, { color: colors.text }]}>
                {i + 1}. {g.text}
              </Text>,
            )}
            {optionRow(g.options, answer[String(i)], (idx) => onAnswer(String(i), idx), `g${i}`)}
          </View>
        ))}

      {(task.kind === 'match' || task.kind === 'listen_match') &&
        (() => {
          const used = new Set(Object.values(answer).filter((v) => typeof v === 'string') as string[]);
          return (
            <>
              {box(
                task.options.map((opt) => (
                  <Text key={opt.id} style={[styles.body, { color: colors.text }]}>
                    <Text style={{ fontWeight: fontWeight.bold, color: colors.tintText }}>{opt.id.toUpperCase()}. </Text>
                    {opt.text}
                  </Text>
                )),
              )}
              {task.prompts.map((prompt, i) => (
                <View key={prompt.id} style={styles.item}>
                  <Text style={[styles.question, { color: colors.text }]}>
                    {i + 1}. {task.kind === 'match' ? prompt.text : s.recording(i + 1)}
                  </Text>
                  <View style={styles.letterRow}>
                    {task.options.map((opt) => {
                      const on = answer[prompt.id] === opt.id;
                      const taken = !on && used.has(opt.id);
                      return (
                        <Pressable
                          key={opt.id}
                          testID={`mock-match-${prompt.id}-${opt.id}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          onPress={() => onAnswer(prompt.id, on ? null : opt.id)}
                          style={[
                            styles.letterBtn,
                            { backgroundColor: on ? colors.tint : colors.card, borderColor: on ? colors.tint : colors.border, opacity: taken ? 0.35 : 1 },
                          ]}
                        >
                          <Text style={[styles.letterText, { color: on ? colors.onTint : colors.text }]}>{opt.id.toUpperCase()}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </>
          );
        })()}

      {task.kind === 'gap_type' &&
        task.gaps.map((g, i) => (
          <View key={`gt-${i}`} style={styles.item}>
            {box(
              <Text style={[styles.body, { color: colors.text }]}>
                {i + 1}. {g.text}
              </Text>,
            )}
            <AnswerInput
              bare
              target={target}
              cardKey={`mock-gap-${i}`}
              testID={`mock-gap-${i}`}
              placeholder={g.hint ? `${g.hint}…` : undefined}
              placeholderTextColor={colors.textMuted}
              value={String(answer[String(i)] ?? '')}
              onChangeText={(v) => onAnswer(String(i), v)}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            />
          </View>
        ))}

      {task.kind === 'dictation' && (
        <AnswerInput
          bare
          target={target}
          cardKey="mock-dictation"
          testID="mock-dictation"
          value={String(answer.text ?? '')}
          onChangeText={(v) => onAnswer('text', v)}
          multiline
          style={[styles.input, styles.textarea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
        />
      )}

      {task.kind === 'form_fill' && (
        <>
          <Text style={[styles.body, { color: colors.text }]}>{task.context}</Text>
          {task.message
            ? textBox(
                s.formMessage,
                <Text testID="mock-form-message" style={[styles.body, { color: colors.text }]}>
                  {task.message}
                </Text>,
              )
            : null}
          {task.fields.map((f) => (
            <View key={f.id} style={styles.item}>
              <Text style={[styles.small, { color: colors.textMuted }]}>{f.label}</Text>
              <AnswerInput
                bare
                target={target}
                cardKey={`mock-field-${f.id}`}
                testID={`mock-field-${f.id}`}
                value={String(answer[f.id] ?? '')}
                onChangeText={(v) => onAnswer(f.id, v)}
                keyboardType={f.type === 'number' ? 'numeric' : 'default'}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </View>
          ))}
        </>
      )}

      {task.kind === 'short_message' && (
        <>
          <Text style={[styles.body, { color: colors.text }]}>{task.prompt}</Text>
          <AnswerInput
            bare
            target={target}
            cardKey="mock-message"
            testID="mock-message"
            value={String(answer.text ?? '')}
            onChangeText={(v) => onAnswer('text', v)}
            multiline
            style={[styles.input, styles.textarea, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <Text testID="mock-word-count" style={[styles.small, { color: colors.textMuted }]}>
            {s.wordCount(countWords(String(answer.text ?? '')), task.minWords)}
          </Text>
        </>
      )}

      {glossary.length > 0 && (
        <View style={styles.glossary}>
          <Pressable testID="mock-glossary-toggle" accessibilityRole="button" style={styles.linkBox} onPress={() => setShowGlossary((v) => !v)}>
            <Text style={[styles.link, { color: colors.tintText }]}>{showGlossary ? s.glossaryHide : s.glossaryShow(glossary.length)}</Text>
          </Pressable>
          {showGlossary &&
            glossary.map((e) => (
              <Text key={e.itemId} testID="mock-glossary-entry" style={[styles.small, { color: colors.text }]}>
                {e.term} = {e.meaning}
              </Text>
            ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  instruction: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, lineHeight: lineHeight.md },
  hint: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  body: { fontSize: fontSize.md, lineHeight: lineHeight.md },
  small: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  link: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  linkBox: { minHeight: tapTarget, justifyContent: 'center' },
  item: { gap: spacing.sm },
  question: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, lineHeight: lineHeight.md },
  box: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  textBox: { borderLeftWidth: 4, borderRadius: radius.xs, marginBottom: spacing.sm },
  textLabel: { fontSize: fontSize.xs, fontWeight: fontWeight.bold, lineHeight: lineHeight.xs, textTransform: 'uppercase' },
  options: { gap: spacing.sm },
  tfRow: { flexDirection: 'row', gap: spacing.sm },
  tfBtn: { flex: 1, minHeight: tapTarget, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  tfText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  letterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  letterBtn: { width: tapTarget, minHeight: tapTarget, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  letterText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  audioBox: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, alignItems: 'flex-start' },
  playBtn: { minHeight: tapTarget, borderRadius: radius.md, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  playRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  playText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: tapTarget, fontSize: fontSize.md },
  textarea: { minHeight: tapTarget * 3, textAlignVertical: 'top' },
  glossary: { gap: spacing.xs },
});
