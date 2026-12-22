import {
  CAFE_EN,
  CAR_EN,
  GREETINGS_EN,
  SPEECH_EN,
  SUITCASE_EN,
  UPSTAIRS_EN,
  listenTeaser,
  listenTitle,
  listeningItems,
  quizKeyFor,
  runKeyFor,
} from '@/lib/speech/listening';
import { setLanguage, t } from '@/lib/i18n';

const STORIES = [
  [CAFE_EN, 'en-cafe', 'A1', 'Today, yes.'],
  [SUITCASE_EN, 'en-suitcase', 'A2', 'A fire station?'],
  [UPSTAIRS_EN, 'en-upstairs', 'B1', 'a bribe'],
  [CAR_EN, 'en-car', 'B2', 'off the hook'],
  [SPEECH_EN, 'en-speech', 'C1', 'talked into it'],
] as const;

afterEach(() => setLanguage('en'));

describe('the English listening stories', () => {
  it('stand after the greetings, from A1 to C1', () => {
    expect(listeningItems('en').map((x) => x.id)).toEqual([GREETINGS_EN.id, 'en-cafe', 'en-suitcase', 'en-upstairs', 'en-car', 'en-speech']);
  });

  it.each(STORIES)('%#: 10 questions with 3 different options, own keys and a length', (item, id, level) => {
    expect(item.id).toBe(id);
    expect(item.lang).toBe('en');
    expect(item.level).toBe(level);
    expect(item.durationSec).toBeGreaterThan(60);
    expect(item.pairs).toHaveLength(0);
    const questions = item.questions ?? [];
    expect(questions).toHaveLength(10);
    expect(new Set(questions.map((q) => q.id)).size).toBe(10);
    for (const q of questions) {
      expect(new Set(q.options).size).toBe(3);
      expect(q.answer >= 0 && q.answer < 3).toBe(true);
    }
    // the right answer is not always in the same place
    expect(new Set(questions.map((q) => q.answer)).size).toBe(3);
    expect(runKeyFor(item)).toBe(`speech-listen-run-${id}`);
    expect(quizKeyFor(item)).toBe(`speech-listen-quiz-${id}`);
  });

  it.each(STORIES)('%#: the phrase question is explained in every app language', (item, _id, _level, phrase) => {
    const note = item.questions?.find((q) => q.q.includes(phrase))?.note ?? {};
    for (const lang of ['en', 'es', 'de', 'hu']) expect(note[lang]).toBeTruthy();
  });

  it.each(['en', 'es', 'de', 'hu'] as const)('%s: every story has its own title and teaser', (lang) => {
    setLanguage(lang);
    const sx = t().speechTab;
    const items = listeningItems('en');
    expect(new Set(items.map((x) => listenTitle(x.id, sx))).size).toBe(items.length);
    expect(new Set(items.map((x) => listenTeaser(x.id, 'en', sx))).size).toBe(items.length);
    expect(listenTitle('en-cafe', sx)).toBe(sx.cafeTitle);
    expect(listenTeaser('en-speech', 'en', sx)).toBe(sx.speechTeaser);
  });
});
