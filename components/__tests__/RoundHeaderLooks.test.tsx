// The drill header in the four looks: the look's own line icon on the feedback button, no emoji.
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: ({ name }: { name: string | { web: string } }) => <View testID={`sym-${typeof name === 'string' ? name : name.web}`} /> };
});
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());

import { render, waitFor } from '@testing-library/react-native';

import RoundHeader from '@/components/RoundHeader';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';

it.each<[SkinId, string]>([
  ['night', 'chat_bubble'],
  ['vonal', 'chat_bubble'],
  ['edes', 'favorite'],
  ['radio', 'chat_bubble'],
  ['verseny', 'chat_bubble'],
  ['nepi', 'chat_bubble'],
])('%s: line icon %s in the drill header', async (skin, icon) => {
  await getDb().setSkin(skin);
  const view = render(
    <ThemeProvider>
      <RoundHeader level="A1" languagePair="es-en" currentCard="test:card" />
    </ThemeProvider>,
  );
  await waitFor(() => expect(view.getByTestId(`sym-${icon}`)).toBeTruthy());
  expect(view.queryByText('💬')).toBeNull();
});
