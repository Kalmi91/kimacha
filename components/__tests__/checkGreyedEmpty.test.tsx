// Q11: the docked Check is greyed out (disabled) while the answer is empty; Next is never disabled by these callers.

import { View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import Colors from '@/constants/Colors';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { DockActionButton } from '@/components/learn/DockedAction';
import { ClozeDrillItem, NounDrillItem } from '../grammar/TypedKinds';
import { WriteDrillItem } from '../grammar/NewKinds';
import { TransformDrillItem } from '../grammar/drill/WhyTransformItems';
import { FormDrillItem } from '../grammar/drill/MatchFormItems';
import type { ClozeItem, FormItem, NounItem, TransformItem, WriteItem } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme, skinMix: null }),
}));

const SKINS: [string, string][] = [
  ['classic', 'light'],
  ['brutal', 'brand-light'],
  ['soft (night)', 'night-dark'],
];

function Host({ children }: { children: React.ReactNode }) {
  const dock = useDockSlot(Colors.light);
  return (
    <View style={{ flex: 1 }}>
      <DockSlotProvider host={dock}>{children}</DockSlotProvider>
      {dock.node}
    </View>
  );
}

const L = (en: string) => ({ en, es: en, hu: en, de: en });
const CLOZE: ClozeItem = { kind: 'opencloze', id: 'c1', text: 'Me llamo Ana. ___ de México y ___ 25 años.', answers: ['soy', 'tengo'], tr: L('x'), why: L('y') };
const NOUN: NounItem = { kind: 'noun', id: 'n1', base: 'la ciudad', ask: L('plural'), answer: 'las ciudades', why: L('la -> las') };
const WRITE: WriteItem = { kind: 'write', id: 'w1', prompt: L('I am tired.'), es: 'Estoy cansado.', accept: [], why: L('estar') } as unknown as WriteItem;
const TRANSFORM: TransformItem = { kind: 'transform', id: 'tr1', tense: { from: 'presente', to: 'indefinido' }, prompt: L('Como pan.'), answer: 'Comí pan.', wordIds: [], why: L('past') };
const FORM: FormItem = { kind: 'form', id: 'fo1', verb: 'hablar', person: 'yo', answer: 'hablo', table: 't' } as FormItem;

const off = (id: string) => !!screen.getByTestId(id).props.accessibilityState?.disabled;

describe.each(SKINS)('DockActionButton, skin %s', (_name, theme) => {
  beforeEach(() => {
    mockTheme = theme;
  });

  it('a disabled Check shows as disabled and does not fire onPress', () => {
    const onPress = jest.fn();
    render(<DockActionButton testID="chk" tone="check" disabled onPress={onPress} />);
    expect(off('chk')).toBe(true);
    fireEvent.press(screen.getByTestId('chk'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('an enabled Check fires onPress', () => {
    const onPress = jest.fn();
    render(<DockActionButton testID="chk" tone="check" onPress={onPress} />);
    expect(off('chk')).toBe(false);
    fireEvent.press(screen.getByTestId('chk'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('docked Check is disabled while the input is empty', () => {
  beforeEach(() => {
    mockTheme = 'light';
  });

  it('noun (typed answer): empty off, one char on, cleared off, Next on after the answer', async () => {
    render(<Host><NounDrillItem item={NOUN} learnedLang="es" contentLang="en" strictAccents onDone={jest.fn()} /></Host>);
    expect(off('noun-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('noun-input'), 'l');
    expect(off('noun-check')).toBe(false);
    fireEvent.changeText(screen.getByTestId('noun-input'), '');
    expect(off('noun-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('noun-input'), 'las ciudades');
    fireEvent.press(screen.getByTestId('noun-check'));
    await act(async () => {});
    expect(off('grammar-next')).toBe(false);
  });

  it('cloze: off while any gap is empty', async () => {
    render(<Host><ClozeDrillItem item={CLOZE} learnedLang="es" contentLang="en" strictAccents onDone={jest.fn()} /></Host>);
    expect(off('cloze-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('cloze-input-0'), 'soy');
    expect(off('cloze-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('cloze-input-1'), 'tengo');
    expect(off('cloze-check')).toBe(false);
    fireEvent.changeText(screen.getByTestId('cloze-input-0'), '');
    expect(off('cloze-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('cloze-input-0'), 'soy');
    fireEvent.press(screen.getByTestId('cloze-check'));
    await act(async () => {});
    expect(off('grammar-next')).toBe(false);
  });

  it('write', async () => {
    render(<Host><WriteDrillItem item={WRITE} learnedLang="es" contentLang="en" strictAccents onDone={jest.fn()} /></Host>);
    expect(off('write-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('write-input'), 'E');
    expect(off('write-check')).toBe(false);
    fireEvent.changeText(screen.getByTestId('write-input'), '  ');
    expect(off('write-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('write-input'), 'Estoy cansado.');
    fireEvent.press(screen.getByTestId('write-check'));
    await act(async () => {});
    expect(off('grammar-next')).toBe(false);
  });

  it('transform', async () => {
    render(<Host><TransformDrillItem item={TRANSFORM} contentLang="en" strictAccents colors={Colors.light} s={t()} onDone={jest.fn()} /></Host>);
    expect(off('transform-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('transform-input'), 'C');
    expect(off('transform-check')).toBe(false);
    fireEvent.changeText(screen.getByTestId('transform-input'), '');
    expect(off('transform-check')).toBe(true);
    fireEvent.changeText(screen.getByTestId('transform-input'), 'Comí pan.');
    fireEvent.press(screen.getByTestId('transform-check'));
    await act(async () => {});
    expect(off('transform-next')).toBe(false);
  });

  it('form', async () => {
    render(<Host><FormDrillItem item={FORM} table={undefined} contentLang="en" learnedLang="es" colors={Colors.light} s={t()} onDone={jest.fn()} /></Host>);
    expect(off('formCheck')).toBe(true);
    fireEvent.changeText(screen.getByTestId('formInput'), 'h');
    expect(off('formCheck')).toBe(false);
    fireEvent.changeText(screen.getByTestId('formInput'), '');
    expect(off('formCheck')).toBe(true);
    fireEvent.changeText(screen.getByTestId('formInput'), 'hablo');
    fireEvent.press(screen.getByTestId('formCheck'));
    await act(async () => {});
    expect(off('grammar-next')).toBe(false);
  });
});
