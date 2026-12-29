// Slice 5 of the looks: a window resize keeps the real Learn card (typed text, progress), and every new look can be a part
// of My mix beside an old one.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({ ...require('@/test-utils/mocks').focusEffectRouterMock(), useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));

let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const mockItems = [['mother', 'madre'], ['father', 'padre'], ['house', 'casa']].map(([en, es], i) => ({
  id: `rf-${i}`, en, es, exampleEn: `The ${en}.`, exampleEs: `La ${es}.`, kind: 'word' as const, section: 'Test', order: i,
}));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform, TextInput, useColorScheme } from 'react-native';
import * as RN from 'react-native';

import PracticeRound from '@/components/grammar/practice/PracticeRound';
import { DEFAULT_SKIN_MIX, type SkinMix } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { practiceFor } from '@/lib/grammar/lessonPractice';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import PcicScreen from '../index';

jest.setTimeout(60000);
const flush = makeFlush(8);
(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };

async function reset(intro: boolean) {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.resetGameProgress(FLOW_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(10);
  await db.setIntroCard(intro);
  await db.setGrammarPalette('brand');
}

const tree = () => <ThemeProvider><PcicScreen /></ThemeProvider>;
let focusSpy: jest.SpyInstance;
let os: { restore(): void } | null = null;
beforeEach(() => {
  focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
});
afterEach(() => {
  focusSpy.mockRestore();
  os?.restore();
  os = null;
  mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
});

describe('R9: 1440 -> 800 -> 1440 on the real Learn card', () => {
  const resize = (view: ReturnType<typeof render>, width: number) => {
    mockWindow = { ...mockWindow, width };
    view.rerender(tree());
  };

  it('the typing card keeps the typed text', async () => {
    os = jest.replaceProperty(Platform, 'OS', 'web');
    await reset(false);
    await getDb().setSkin('vonal');
    const view = render(tree());
    await flush();
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'mad');
    for (const width of [800, 1440]) {
      resize(view, width);
      await flush();
      expect(view.UNSAFE_getByType(TextInput).props.value).toBe('mad');
    }
  });

  it('the new-word card keeps its word and the progress', async () => {
    os = jest.replaceProperty(Platform, 'OS', 'web');
    await reset(true);
    await getDb().setSkin('night');
    const view = render(tree());
    await flush();
    await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); });
    await flush();
    const seen = () => [view.getByTestId('intro-word').props.children, RN.StyleSheet.flatten(view.getByTestId('learn-progress-fill').props.style).width];
    const before = seen();
    expect(before[0]).toBe('padre');
    for (const width of [800, 1440]) {
      resize(view, width);
      await flush();
      expect(seen()).toEqual(before);
    }
  });
});

describe('R11: a new look as a part of My mix', () => {
  const NEW = ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const;
  const cases = NEW.flatMap((look) =>
    (['font', 'colors', 'shape'] as const).flatMap((part) => (['light', 'dark'] as const).map((mode) => [look, part, mode] as const)),
  );
  let scheme: jest.SpyInstance;
  afterEach(() => scheme.mockRestore());

  it.each(cases)('%s as %s, %s: the Learn tab and a practice round are drawn', async (look, part, mode) => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue(mode);
    const mix: SkinMix = { ...DEFAULT_SKIN_MIX, colors: 'gamer', font: 'retro95', shape: 'popart', [part]: look };
    await reset(true);
    await getDb().setSkinMix(mix);
    await getDb().setSkin('mix');
    const learn = render(tree());
    await flush();
    expect(learn.getByTestId('intro-word')).toHaveTextContent('madre');
    learn.unmount();
    const round = render(
      <ThemeProvider>
        <PracticeRound practice={practiceFor('es', 'indefinido-imperfecto')!} exerciseId="why" topicId="indefinido-imperfecto" contentLang="en" learnedLang="es"
          progressRows={[]} saveRow={() => {}} onClose={() => {}} endHeader={<></>} feedback={{ level: 'A2', languagePair: 'en→es', card: 'grammar:test' }} />
      </ThemeProvider>,
    );
    await flush();
    expect(round.getByTestId('grammar-drill-progress')).toBeTruthy();
  });
});
