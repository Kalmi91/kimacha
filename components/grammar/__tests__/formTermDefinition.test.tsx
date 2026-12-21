// FB861: tapping the grammar term of a form task ("superlativo") shows what it means; the item still plays as before.

import { fireEvent, render, screen } from '@testing-library/react-native';

import Colors from '@/constants/Colors';
import { FormDrillItem } from '../drill/MatchFormItems';
import type { FormItem } from '@/lib/grammar/lessonTypes';
import { termDefinition } from '@/lib/grammar/termDefinitions';
import { t } from '@/lib/i18n';
import csData from '@/data/games/grammar/es/comparativos-superlativos.json';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const ITEM = { kind: 'form', id: 'cs-form-08', verb: 'superlativo', person: 'pequeño (edad)', answer: 'el menor', table: 'irregulares' } as FormItem;

function renderItem(item: FormItem, onDone = jest.fn()) {
  render(<FormDrillItem item={item} table={undefined} contentLang="en" learnedLang="es" colors={Colors.light} s={t()} onDone={onDone} />);
  return onDone;
}

it('tapping the term shows its definition, tapping again hides it', () => {
  renderItem(ITEM);
  expect(screen.queryByTestId('form-term-definition')).toBeNull();
  fireEvent.press(screen.getByTestId('form-term'));
  expect(screen.getByTestId('form-term-definition').props.children).toBe(termDefinition('superlativo', 'en'));
  fireEvent.press(screen.getByTestId('form-term'));
  expect(screen.queryByTestId('form-term-definition')).toBeNull();
});

it('the item still plays: typing the answer and checking works', () => {
  renderItem(ITEM);
  fireEvent.press(screen.getByTestId('form-term'));
  fireEvent.changeText(screen.getByTestId('formInput'), 'el menor');
  fireEvent.press(screen.getByTestId('formCheck'));
  expect(screen.getByTestId('grammar-next')).toBeTruthy();
});

it('a label that is not a known term is plain text', () => {
  renderItem({ ...ITEM, verb: 'hablar', person: 'yo', answer: 'hablo' });
  expect(screen.queryByTestId('form-term')).toBeNull();
});

it('every term label used in comparativos-superlativos has a definition', () => {
  const items = (csData as unknown as { items: { kind: string; verb?: string }[] }).items;
  const verbs = new Set(items.filter((i) => i.kind === 'form').map((i) => i.verb as string));
  expect(verbs.size).toBeGreaterThan(0);
  for (const v of verbs) expect(termDefinition(v, 'en')).toBeTruthy();
});
