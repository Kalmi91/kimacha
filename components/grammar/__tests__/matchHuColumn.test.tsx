// A Hungarian speaker learning English (hu -> en) used to get the match task in Spanish + English: the pairs are
// literal {es, en} and the source column picked the Spanish half. The source column must be Hungarian.

import { render, screen } from '@testing-library/react-native';

import Colors from '@/constants/Colors';
import { MatchDrillItem } from '../drill/MatchFormItems';
import { huPairMap } from '@/lib/grammar/huPairs';
import { lessonFor } from '@/lib/grammar/syllabus';
import { isMatchItem } from '@/lib/games/content';
import type { MatchItem } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const s = t();
const MATCH: MatchItem = {
  kind: 'match',
  id: 'hu-m1',
  pairs: [
    { es: 'Trabajé ayer.', en: 'I worked yesterday.' },
    { es: '¿Trabajaste ayer?', en: 'Did you work yesterday?' },
  ],
};
const HU = { 'I worked yesterday.': 'Tegnap dolgoztam.', 'Did you work yesterday?': 'Dolgoztál tegnap?' };

const renderMatch = (huText?: Record<string, string>) =>
  render(<MatchDrillItem item={MATCH} contentLang="hu" learnedLang="en" huText={huText} colors={Colors.light} s={s} onDone={jest.fn()} />);

describe('match task for a Hungarian speaker', () => {
  it('hu -> en: one column Hungarian, one English, no Spanish', () => {
    renderMatch(HU);
    expect(screen.getByText('Tegnap dolgoztam.')).toBeTruthy();
    expect(screen.getByText('Dolgoztál tegnap?')).toBeTruthy();
    expect(screen.getByText('I worked yesterday.')).toBeTruthy();
    expect(screen.queryByText('Trabajé ayer.')).toBeNull();
    expect(screen.queryByText('¿Trabajaste ayer?')).toBeNull();
  });

  it('the Hungarian text of a real lesson comes from its grammar-hu sidecar, only for that lesson', () => {
    const map = huPairMap('en', 'past_simple_regular');
    expect(map?.['Did you work yesterday?']).toBe('Dolgoztál tegnap?');
    expect(huPairMap('en', 'no_such_lesson')).toBeNull();
    const lesson = lessonFor('en', 'past_simple_regular');
    expect(lesson?.items.some(isMatchItem)).toBe(true);
  });
});
