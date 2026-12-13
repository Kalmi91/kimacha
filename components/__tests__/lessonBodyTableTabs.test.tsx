// the single-verb tables of indefinido-regular form one tabbed, compact group: one table
// is visible at a time, with 2-column cells.
import { fireEvent, render, screen } from '@testing-library/react-native';

import LessonBody from '../grammar/LessonBody';
import ind10Json from '@/data/games/grammar/es/indefinido-regular.json';
import serEstarJson from '@/data/games/grammar/es/ser-estar.json';
import { groupTableRuns } from '@/lib/grammar/tableGroups';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));

const ind10 = ind10Json as unknown as LessonV2;
const serEstar = serEstarJson as unknown as LessonV2;
// only the run of single-verb tables: the lesson's two four-column tables also have a yo row
const singleVerbTables = ind10.body.filter((b) => b.kind === 'table' && /^ind(-reg-|10-)/.test(b.id));

describe('groupTableRuns', () => {
  it('turns the consecutive single-verb tables into one tabs entry', () => {
    const entries = groupTableRuns(ind10.body);
    const tabs = entries.filter((e) => e.kind === 'tabs');
    expect(tabs).toHaveLength(1);
    if (tabs[0].kind !== 'tabs') return;
    expect(tabs[0].tables).toHaveLength(19);
    // the two four-column tables stay separate blocks next to the text, list, usage, contrast and tips
    expect(entries.filter((e) => e.kind === 'block').length).toBeGreaterThan(2);
  });

  it('leaves short runs (ser-estar: two tables) as plain blocks', () => {
    const entries = groupTableRuns(serEstar.body);
    expect(entries.every((e) => e.kind === 'block')).toBe(true);
    expect(entries).toHaveLength(serEstar.body.length);
  });
});

describe('LessonBody table tabs', () => {
  // a regular form is drawn as two texts (stem, ending), so the third-person-plural ending is what the test looks for
  it('shows one table at a time, switched by the verb chips', () => {
    render(<LessonBody blocks={singleVerbTables} contentLang="en" learnedLang="es" />);
    expect(screen.queryByTestId('table-ind-reg-salir')).toBeTruthy();
    expect(screen.queryByTestId('table-ind-reg-cenar')).toBeNull();
    expect(screen.queryByText('ieron')).toBeTruthy();
    fireEvent.press(screen.getByTestId('table-tab-ind-reg-cenar'));
    expect(screen.queryByTestId('table-ind-reg-cenar')).toBeTruthy();
    expect(screen.queryByTestId('table-ind-reg-salir')).toBeNull();
    expect(screen.queryByText('aron')).toBeTruthy();
    expect(screen.queryByText('ieron')).toBeNull();
  });

  it('draws the six persons in compact cells (3 + 3)', () => {
    render(<LessonBody blocks={singleVerbTables} contentLang="en" learnedLang="es" />);
    expect(screen.getAllByTestId(/^compact-cell-/)).toHaveLength(6);
    for (const person of ['yo', 'tú', 'él/ella/usted', 'nosotros', 'vosotros', 'ellos/ellas/ustedes']) {
      expect(screen.queryByText(person)).toBeTruthy();
    }
  });
});
