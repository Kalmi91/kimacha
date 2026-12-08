// The four typed task kinds stop the read-aloud once, when the learner leaves (the screen unmounts), not before.

import { render } from '@testing-library/react-native';

import { BankDrillItem, ClozeDrillItem, FixDrillItem, NounDrillItem } from '../grammar/TypedKinds';
import type { BankItem, ClozeItem, FixItem, NounItem } from '@/lib/grammar/lessonTypes';
import { stopSpeaking } from '@/lib/speech';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

const L = (en: string) => ({ en, es: en });
const CLOZE: ClozeItem = { kind: 'opencloze', id: 'c1', text: 'Me llamo Ana. ___ de México.', answers: ['soy'], tr: L('x'), why: L('x') };
const FIX: FixItem = { kind: 'fix', id: 'f1', es: 'Mi hermano es en Madrid.', wrongIndex: 2, answer: 'está', explain: L('x'), tr: L('x') };
const BANK: BankItem = { kind: 'bank', id: 'b1', bank: ['alto', 'rojo'], es: 'Las chicas son ___ .', word: 'alto', answer: 'altas', tr: L('x'), why: L('x') };
const NOUN: NounItem = { kind: 'noun', id: 'n1', base: 'la ciudad', ask: L('plural'), answer: 'las ciudades', why: L('x') };
const onDone = jest.fn();
const props = { learnedLang: 'es', contentLang: 'en', strictAccents: true, onDone } as const;

beforeEach(() => (stopSpeaking as jest.Mock).mockClear());

it.each([
  ['cloze', <ClozeDrillItem key="c" item={CLOZE} {...props} />],
  ['fix', <FixDrillItem key="f" item={FIX} {...props} />],
  ['bank', <BankDrillItem key="b" item={BANK} {...props} />],
  ['noun', <NounDrillItem key="n" item={NOUN} {...props} />],
])('%s: stopSpeaking runs once on unmount, not on mount or rerender', (_kind, el) => {
  const view = render(el);
  view.rerender(el);
  expect(stopSpeaking).not.toHaveBeenCalled();
  view.unmount();
  expect(stopSpeaking).toHaveBeenCalledTimes(1);
});
