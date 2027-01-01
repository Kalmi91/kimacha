import type { LessonTestQuestion } from '@/lib/grammar/lessonTest';
import ExamChoiceCard from '@/components/exam/ExamChoiceCard';
import ExamMatchCard from '@/components/exam/ExamMatchCard';
import ExamTilesCard from '@/components/exam/ExamTilesCard';
import ExamTypeCard, { type LookedUp } from '@/components/exam/ExamTypeCard';

export type { LookedUp };

// One question of a grammar test on its exam card (the lesson test and the random round share it).
// `instant`: no reveal and Next on the card, `onDone` fires at once (the match card has no such mode, the random round leaves it out).
export default function TestQuestionView({
  q,
  learnedLang,
  strictAccents,
  instant,
  matchAtOnce,
  bottomPad,
  onDone,
}: {
  q: LessonTestQuestion;
  learnedLang: string;
  strictAccents: boolean;
  instant?: boolean;
  /** Only the lesson test: a wrong match pairing reports at once (the shared feedback shows the pairs). The other screens keep the card's own reveal. */
  matchAtOnce?: boolean;
  bottomPad?: number;
  onDone: (correct: boolean, given?: string, lookedUp?: LookedUp) => void;
}) {
  const v = q.view;
  switch (v.card) {
    case 'choice':
      return <ExamChoiceCard heading={v.heading} text={v.text} tr={v.tr} options={v.options} correctIndex={v.correctIndex} instant={instant} onDone={onDone} />;
    case 'type':
      return (
        <ExamTypeCard
          prompt={v.prompt}
          bottomPad={bottomPad}
          hint={v.hint}
          answer={v.answer}
          accept={v.accept}
          sentence={v.sentence}
          targetLang={learnedLang}
          strictAccents={strictAccents}
          keepUmlauts={v.keepUmlauts}
          term={v.term}
          instant={instant}
          showDiff
          onDone={onDone}
        />
      );
    case 'tiles':
      return <ExamTilesCard prompt={v.prompt} answerTokens={v.answerTokens} acceptTokens={v.acceptTokens} sentence={v.sentence} distractors={v.distractors ?? []} instant={instant} onDone={onDone} />;
    case 'match':
      return <ExamMatchCard pairs={v.pairs} instant={matchAtOnce} onDone={onDone} />;
  }
}
