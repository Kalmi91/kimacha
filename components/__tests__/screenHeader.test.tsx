import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { ScreenHeader } from '@/components/ScreenHeader';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(6);

const show = async (palette: 'classic' | 'brand', ui: React.JSX.Element) => {
  await getDb().setGrammarPalette(palette);
  const view = render(<ThemeProvider>{ui}</ThemeProvider>);
  await flush();
  return view;
};

describe('ScreenHeader', () => {
  it('page family: 44 px box, 22 pt title, a 44 px empty right side, back goes once', async () => {
    const onBack = jest.fn();
    const view = await show('classic', <ScreenHeader title="Page" onBack={onBack} testID="x-back" />);
    const back = view.getByLabelText('Back');
    expect(back.props.accessibilityRole).toBe('button');
    expect(StyleSheet.flatten(back.props.style)).toMatchObject({ width: 44, height: 44 });
    expect(StyleSheet.flatten(view.getByText('Page').props.style)).toMatchObject({ fontSize: 22, fontWeight: '700', textAlign: 'center' });
    fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('compact family: 32 px back, 17 pt title, the right side clears the feedback corner, title lines applied', async () => {
    const view = await show('classic', <ScreenHeader title="Compact" onBack={jest.fn()} family="compact" titleLines={1} />);
    expect(StyleSheet.flatten(view.getByText('←').props.style)).toMatchObject({ fontSize: 22, width: 32 });
    const title = view.getByText('Compact');
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 17, fontWeight: '700' });
    expect(title.props.numberOfLines).toBe(1);
    let row = title.parent!;
    while (StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent!;
    const last = row.children[row.children.length - 1];
    if (typeof last === 'string') throw new Error('unexpected text child');
    expect(StyleSheet.flatten(last.props.style)).toEqual({ width: FEEDBACK_CORNER_CLEAR });
  });

  it('close kind: a button named Close with the testID on both looks', async () => {
    for (const palette of ['classic', 'brand'] as const) {
      const view = await show(palette, <ScreenHeader title="Round" onBack={jest.fn()} kind="close" family="compact" testID="round-back" />);
      expect(view.getByLabelText('Close').props.testID).toBe('round-back');
      expect(view.getByText('✕')).toBeTruthy();
      expect(view.queryByText('←')).toBeNull();
      view.unmount();
    }
  });

  it('back kind: the testID is on the brand look only, classic has none', async () => {
    const brand = await show('brand', <ScreenHeader title="Page" onBack={jest.fn()} testID="x-back" />);
    expect(brand.queryByTestId('x-back')).toBeTruthy();
    brand.unmount();
    const classic = await show('classic', <ScreenHeader title="Page" onBack={jest.fn()} testID="x-back" />);
    expect(classic.queryByTestId('x-back')).toBeNull();
  });
});
