// Night answer box: a coloured 6 px left stripe (success / danger), no frame, no gradient badge. Other skins keep the framed box.
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import * as RN from 'react-native';

import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

async function renderWithSkin(skin: SkinId, correct: boolean, frame?: boolean) {
  await getDb().setGrammarPalette('brand');
  await getDb().setSkin(skin);
  const view = render(
    <ThemeProvider>
      <AnswerFeedbackBox correct={correct} testID="box" badgeTestID="title" frame={frame}>
        <Text>explanation</Text>
      </AnswerFeedbackBox>
    </ThemeProvider>,
  );
  await flush();
  return view;
}

describe('AnswerFeedbackBox Night', () => {
  let scheme: jest.SpyInstance;
  beforeEach(() => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
  });
  afterEach(() => scheme.mockRestore());

  it('correct: green left stripe, lighter paper, coloured title text, no gradient badge', async () => {
    await renderWithSkin('night', true);
    await waitFor(() => expect(flat('box')).toMatchObject({ borderLeftWidth: 6, borderLeftColor: '#34D399', backgroundColor: '#273449' }));
    expect(flat('box').borderStyle).not.toBe('dashed');
    expect(screen.queryByTestId('result-badge-gradient')).toBeNull();
    const title = screen.getByTestId('title');
    expect(title.props.children.join('')).toMatch(/^✓ /);
    expect(StyleSheet.flatten(title.props.style).color).toBe('#34D399');
  });

  it('wrong: red left stripe, solid, title starts with the cross', async () => {
    await renderWithSkin('night', false);
    await waitFor(() => expect(flat('box')).toMatchObject({ borderLeftWidth: 6, borderLeftColor: '#F87171' }));
    expect(flat('box').borderStyle).not.toBe('dashed');
    const title = screen.getByTestId('title');
    expect(title.props.children.join('')).toMatch(/^✗ /);
    expect(StyleSheet.flatten(title.props.style).color).toBe('#F87171');
  });

  it('frame: wrong keeps a solid 2 px frame and a borderless badge', async () => {
    await renderWithSkin('night', false, true);
    await waitFor(() => expect(flat('box')).toMatchObject({ borderWidth: 2, borderStyle: 'solid', borderColor: '#F87171' }));
    expect(flat('box').borderLeftWidth).not.toBe(6);
    expect(flat('title').borderWidth).toBe(0);
  });

  it('brutal skin is unchanged: dashed when wrong, ResultBadge present', async () => {
    await renderWithSkin('brutal', false);
    await waitFor(() => expect(flat('box')).toMatchObject({ borderStyle: 'dashed' }));
    expect(screen.getByTestId('title')).toBeTruthy();
  });
});
