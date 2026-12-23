// The mistakes list of a match task used to show the English meanings on the Hungarian screen, although the task
// itself shows Hungarian ones.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill, { type RoundStats } from '@/components/grammar/GrammarDrill';
import GrammarResult from '@/components/grammar/GrammarResult';
import { getDb } from '@/lib/database.web';
import { isMatchItem } from '@/lib/games/content';
import { huPairMap, huPairTexts } from '@/lib/grammar/huPairs';
import type { MatchItem } from '@/lib/grammar/lessonTypes';
import { missOfItem } from '@/lib/grammar/roundMiss';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

beforeEach(async () => {
  const db = getDb();
  await db.setOnboarding('hu', 'es');
  (db as any).__setLevelForTest('A1');
});

describe('missOfItem of a match task', () => {
  const item: MatchItem = { kind: 'match', id: 'm1', pairs: [{ es: 'pidió', en: 'he asked' }, { es: 'durmió', en: 'he slept' }] };

  it('lists the pairs with the Hungarian texts when it gets them', () => {
    expect(missOfItem(item, 'hu', undefined, ['kért', 'aludt'])?.correct).toBe('pidió = kért · durmió = aludt');
  });

  it('keeps the English meanings without them', () => {
    expect(missOfItem(item, 'hu', undefined, null)?.correct).toBe('pidió = he asked · durmió = he slept');
    expect(missOfItem(item, 'en')?.correct).toBe('pidió = he asked · durmió = he slept');
  });
});

describe('Mistakes list on the Hungarian screen', () => {
  it('a wrong match in the drill lists the Hungarian meanings', async () => {
    const lesson = lessonFor('es', 'por-para')!;
    const item = lesson.items.find(isMatchItem) as MatchItem;
    const hu = huPairTexts(item, huPairMap('es', lesson.topic))!;
    expect(hu).not.toBeNull();
    let stats: RoundStats | null = null;
    render(
      <ThemeProvider>
        <GrammarDrill topic={{ ...lesson, items: [item] }} learnedLang="es" contentLang="hu" kinds={['match']} onFinish={() => {}} onRoundStats={(s) => (stats = s)} />
      </ThemeProvider>,
    );
    await flush(2);
    // one wrong pair first, then every pair right
    fireEvent.press(screen.getByTestId('match-left-0'));
    fireEvent.press(screen.getByText(item.pairs[1].es));
    item.pairs.forEach((p, i) => {
      fireEvent.press(screen.getByTestId(`match-left-${i}`));
      fireEvent.press(screen.getByText(p.es));
    });
    await flush(1);
    fireEvent.press(screen.getByTestId('grammar-next'));
    await flush(2);
    expect(stats).not.toBeNull();
    const misses = (stats as unknown as RoundStats).misses;
    expect(misses).toHaveLength(1);
    screen.unmount();
    render(
      <ThemeProvider>
        <GrammarResult correct={0} total={1} misses={misses} onRetake={() => {}} onBack={() => {}} />
      </ThemeProvider>,
    );
    await flush(1);
    expect(screen.getByTestId('grammar-mistake-correct')).toHaveTextContent(item.pairs.map((p, i) => `${p.es} = ${hu[i]}`).join(' · '));
  });
});
