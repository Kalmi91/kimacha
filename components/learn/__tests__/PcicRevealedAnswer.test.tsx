// FB639: after Check, every row of the word card is in the tree (the correct answer, its speaker, the example sentence, the
// translation, the grade buttons). A row dropped by a style or markup change must fail here; where the rows sit is the
// layout lock of scripts/ui-overlap.mjs (jest has no layout engine).
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { fireEvent, render } from '@testing-library/react-native';

import PcicRevealedAnswer from '../PcicRevealedAnswer';
import Colors from '@/constants/Colors';
import { PALETTE_FILLS } from '@/constants/GrammarPalettes';
import type { PcicItem } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import type { Sm2Card } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

jest.setTimeout(30000);

const item = {
  id: 'x-1',
  es: 'el carro / el coche',
  en: 'the car',
  exampleEs: 'Mi padre compró un carro nuevo.',
  exampleEn: 'My father bought a new car.',
  kind: 'word',
  section: 's',
  order: 1,
} as PcicItem;
const card: Sm2Card = {
  itemId: 'x-1', state: 'learning', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0,
  due: '', lastReview: null, introducedAt: null,
};

const renderCard = (nextGrade: 'again' | 'good', accentOnly: boolean, o: { typed?: string; it?: PcicItem; target?: 'es' | 'hu'; best?: string } = {}) =>
  render(
    <ThemeProvider>
      <PcicRevealedAnswer
        colors={Colors.light}
        s={t()}
        typedAnswer={o.typed ?? 'el carr'}
        grade={{ match: nextGrade === 'good' ? 'exact' : 'wrong', best: o.best ?? 'el carro', accentOnly } as never}
        nextGrade={nextGrade}
        current={card}
        currentItem={o.it ?? item}
        today="2026-10-01"
        target={o.target ?? 'es'}
        onGrade={() => {}}
      />
    </ThemeProvider>,
  );

describe('PcicRevealedAnswer keeps every row', () => {
  it('wrong answer: answer + speaker, the other accepted form, sentence, translation, both grade buttons', async () => {
    const view = renderCard('again', false);
    await makeFlush(6)();
    for (const id of [
      'pcic-result-badge', 'pcic-diff-line', 'pcic-correct-answer', 'pcic-correct-speak',
      'pcic-correct-answer-2', 'pcic-correct-speak-2',
      'pcic-example', 'pcic-example-speak', 'pcic-example-gloss',
      'pcic-grades', 'pcic-grade-again', 'pcic-grade-good',
    ]) {
      expect(view.queryByTestId(id)).not.toBeNull();
    }
  });

  it('right answer: the "also" row replaces the second answer row, the accent note shows when forgiven', async () => {
    const view = renderCard('good', true);
    await makeFlush(6)();
    for (const id of ['pcic-correct-answer', 'pcic-correct-speak', 'learn-also', 'pcic-accent-note', 'pcic-example', 'pcic-example-gloss', 'pcic-grade-good']) {
      expect(view.queryByTestId(id)).not.toBeNull();
    }
    expect(view.queryByTestId('pcic-correct-answer-2')).toBeNull();
  });

  it("brand palette: Knew it is filled with the b (blue) colour, Didn't know with the a (pink) one", async () => {
    await getDb().setGrammarPalette('brand');
    const view = renderCard('again', false);
    await makeFlush(6)();
    const bg = (id: string) => StyleSheet.flatten(view.getByTestId(id).props.style).backgroundColor;
    expect(bg('pcic-grade-good')).toBe(PALETTE_FILLS.brand.b);
    expect(bg('pcic-grade-again')).toBe(PALETTE_FILLS.brand.a);
  });

  it('word-only hint: shown for a wrong answer with 2+ extra words, not for one word, a good answer or a sentence card', async () => {
    const long = 'mi padre compró un carro';
    const a = renderCard('again', false, { typed: long });
    await makeFlush(6)();
    expect(a.queryByTestId('pcic-word-only-hint')).not.toBeNull();
    const b = renderCard('again', false);
    await makeFlush(6)();
    expect(b.queryByTestId('pcic-word-only-hint')).toBeNull();
    const c = renderCard('good', false, { typed: long });
    await makeFlush(6)();
    expect(c.queryByTestId('pcic-word-only-hint')).toBeNull();
    const d = renderCard('again', false, { typed: long, it: { ...item, kind: 'sentence' } as PcicItem });
    await makeFlush(6)();
    expect(d.queryByTestId('pcic-word-only-hint')).toBeNull();
  });

  it('Hungarian ABC link: shown for target hu and opens the lesson, absent for es', async () => {
    const hu = { ...item, hu: 'szia', en: 'hello' } as PcicItem;
    const view = renderCard('again', false, { target: 'hu', it: hu, best: 'szia', typed: 'sia' });
    await makeFlush(6)();
    fireEvent.press(view.getByTestId('pcic-hu-abc-link'));
    expect(router.push).toHaveBeenCalledWith('/grammar/kiejtes-abc');
    const es = renderCard('again', false);
    await makeFlush(6)();
    expect(es.queryByTestId('pcic-hu-abc-link')).toBeNull();
  });
});
