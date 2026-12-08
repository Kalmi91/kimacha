// Pins what the Mistakes deck and the Biology deck render around their cards (outer container, scroll view and its
// content container, the header, the done card, the order of the top-level blocks), on the brand and the classic
// look, so one shared deck shell can replace the two copies without a visible change.
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...require('@/test-utils/mocks').focusEffectRouterMock(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
  Redirect: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

// a copy of the real list, so the done state of the Biology deck can empty it for one test
jest.mock('@/data/biologia/ecologia-1-1.json', () => [...jest.requireActual('@/data/biologia/ecologia-1-1.json')]);

import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, TextInput } from 'react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';

import type { GrammarPaletteId } from '@/constants/GrammarPalettes';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import BiologyDeck from '../biology';
import MistakesDeckScreen from '../mistakes/deck';

const flush = makeFlush(8);

type Plain = { type: string; props: Record<string, unknown>; children: (Plain | string)[] | '...' | null };

// host tree with flattened styles and no functions; below `limit` levels only a marker
function plain(node: ReactTestRendererJSON | string, limit: number, depth = 0): Plain | string {
  if (typeof node === 'string') return node;
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node.props ?? {})) {
    if (typeof v === 'function') continue;
    props[k] = k === 'style' || k === 'contentContainerStyle' ? StyleSheet.flatten(v as never) : v;
  }
  let children: Plain['children'] = null;
  if (node.children) children = depth >= limit ? '...' : node.children.map((c) => plain(c as never, limit, depth + 1));
  return { type: node.type, props, children };
}

// the header (first child of the root) in full, the rest of the round down to `limit` levels
function frame(json: ReactTestRendererJSON | ReactTestRendererJSON[] | null, limit: number): Plain | string {
  const root = (Array.isArray(json) ? json[0] : json) as ReactTestRendererJSON;
  const [head, ...rest] = (root.children ?? []) as ReactTestRendererJSON[];
  const shallow = plain({ ...root, children: null }, 0) as Plain;
  return { ...shallow, children: [plain(head, 99), ...rest.map((c) => plain(c, limit, 1))] };
}

// testIDs in tree order
function ids(node: ReactTestRendererJSON | string | null, out: string[] = []): string[] {
  if (!node || typeof node === 'string') return out;
  const id = (node.props as { testID?: string }).testID;
  if (id) out.push(id);
  for (const c of node.children ?? []) ids(c as never, out);
  return out;
}

const seen = (view: ReturnType<typeof render>, limit: number) => {
  const json = view.toJSON();
  return {
    frame: frame(json, limit),
    ids: ids((Array.isArray(json) ? json[0] : json) as ReactTestRendererJSON),
  };
};

async function seedBatch() {
  const result = validateMistakesPayload(sample);
  if (!result.ok) throw new Error(result.error);
  await getDb().saveMistakeBatch(result.batch.batchId, JSON.stringify(result.batch), '2026-09-23T10:00:00.000Z');
}

const looks: GrammarPaletteId[] = ['brand', 'classic'];

describe.each(looks)('deck shell sites, %s look', (look) => {
  const open = async (ui: React.ReactElement) => {
    await getDb().setOnboarding('en', 'es');
    await getDb().setGrammarPalette(look);
    const view = render(<ThemeProvider>{ui}</ThemeProvider>);
    return view;
  };

  beforeEach(() => mockBack.mockClear());

  describe('Biology deck', () => {
    it('loading, round (before and after a check)', async () => {
      const view = await open(<BiologyDeck />);
      expect(seen(view, 3)).toMatchSnapshot('loading');
      await flush();
      expect(seen(view, 3)).toMatchSnapshot('round before check');
      fireEvent.press(view.getByTestId('biology-option-0'));
      await flush();
      expect(seen(view, 3)).toMatchSnapshot('round after check');
    });

    it('done card: title, button label, one call of the handler', async () => {
      const list = require('@/data/biologia/ecologia-1-1.json') as unknown[];
      const saved = list.splice(0);
      try {
        const view = await open(<BiologyDeck />);
        await flush();
        expect(seen(view, 99)).toMatchSnapshot('done');
        expect(view.getByText(t().biology.allDone)).toBeTruthy();
        fireEvent.press(view.getByText(t().biology.back));
        expect(mockBack).toHaveBeenCalledTimes(1);
      } finally {
        list.push(...saved);
      }
    });
  });

  describe('Mistakes deck', () => {
    it('loading, round (before and after a check)', async () => {
      await seedBatch();
      const view = await open(<MistakesDeckScreen />);
      expect(seen(view, 3)).toMatchSnapshot('loading');
      await flush();
      expect(seen(view, 3)).toMatchSnapshot('round before check');
      fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'No tengo tomate.');
      fireEvent.press(view.getByText('✓ Check'));
      await flush();
      expect(seen(view, 3)).toMatchSnapshot('round after check');
    });

    it('done card: title, button label, one call of the handler', async () => {
      // the database keeps the batch the other test saved: an empty deck is the done state
      const batches = jest.spyOn(getDb(), 'getMistakeBatches').mockResolvedValue([]);
      try {
        const view = await open(<MistakesDeckScreen />);
        await flush();
        expect(seen(view, 99)).toMatchSnapshot('done');
        expect(view.getByText(t().mistakes.allDone)).toBeTruthy();
        fireEvent.press(view.getAllByText(t().mistakes.title).slice(-1)[0]);
        expect(mockBack).toHaveBeenCalledTimes(1);
      } finally {
        batches.mockRestore();
      }
    });
  });
});
