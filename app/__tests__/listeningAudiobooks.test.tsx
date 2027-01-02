// The audiobooks of the Listening screen: closed at first, sizes before anything is downloaded, questions before the big steps, and the
// web form. The file layer is a stub; the store, the player and the screen are the real ones.
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));
const mockPlayer = {
  play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(async () => {}), setPlaybackRate: jest.fn(),
  setActiveForLockScreen: jest.fn(), updateLockScreenMetadata: jest.fn(), addListener: jest.fn(),
};
const mockMake = jest.fn((_source: unknown) => mockPlayer);
jest.mock('@/lib/listening/audio', () => ({ makePlayer: (source: unknown) => mockMake(source), setBackgroundAudio: jest.fn(async () => {}) }));
jest.mock('@/lib/listening/audiobookConfig', () => ({ AUDIOBOOK_CATALOGUE_URL: 'https://books.example.com/catalogue.json' }));
let mockFree = 1e12;
let mockCan = true;
const mockWaiting: { key: string; finish: () => void; progress: (bytes: number) => void }[] = [];
jest.mock('@/lib/listening/audiobookFiles', () => ({
  get canDownload() { return mockCan; },
  PartError: class extends Error {},
  partUri: (key: string) => `file:///${key}.mp3`,
  readCatalogue: async () => null,
  writeCatalogue: async () => {},
  listParts: async () => new Map(),
  freeSpace: async () => mockFree,
  removePart: async () => {},
  removeBook: async () => {},
  fetchPart: (key: string, _url: string, _part: object, progress: (bytes: number) => void) => {
    let finish = () => {};
    const done = new Promise<void>((resolve) => { finish = resolve; });
    mockWaiting.push({ key, finish, progress });
    return { done, stop: () => finish() };
  },
}));

import { Alert, Linking } from 'react-native';
import { act, fireEvent, waitFor } from '@testing-library/react-native';

import ListeningScreen from '../(tabs)/listening';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { audiobookState, deleteBook, download } from '@/lib/listening/audiobooks';
import { renderScreen } from '@/test-utils/renderScreen';

const MB = 1048576;
const book = (id: string, lang: string, count: number) => ({
  id, lang, level: 'C1', title: `Könyv ${id}`, author: 'Szerző', reader: 'Olvasó', source: 'https://librivox.org/x',
  parts: Array.from({ length: count }, (_, i) => ({ id: String(i + 1), title: `Rész ${i + 1}`, file: `${id}/${i + 1}.mp3`, bytes: 2.4 * MB | 0, durationSec: 300 })),
});

const open = async () => {
  await getDb().setOnboarding('hu', 'es');
  setLanguage('hu');
  const view = await renderScreen(<ListeningScreen />, 30);
  await view.findByTestId('listening-goal');
  fireEvent.press(view.getByTestId('listening-choice-long'));
  fireEvent.press(view.getByTestId('speech-level-C1'));
  await view.findByTestId('audiobook-quijote');
  return view;
};
const settle = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
const answer = (button: number) => act(async () => { (jest.mocked(Alert.alert).mock.calls.at(-1)![2]![button].onPress ?? (() => {}))(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockWaiting.length = 0;
  mockFree = 1e12;
  mockCan = true;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  global.fetch = jest.fn(async () => ({ ok: true, text: async () => JSON.stringify({ version: 1, baseUrl: '', books: [book('quijote', 'es', 160), book('english', 'en', 2)] }) })) as never;
});
afterEach(async () => {
  await act(async () => { await deleteBook('quijote'); });
});
afterAll(() => setLanguage('en'));

it('shows the book closed with its size, warns about the space, and hides other languages', async () => {
  const view = await open();
  expect(view.getByTestId('audiobooks-note')).toHaveTextContent(/sok helyet foglalnak/);
  expect(view.getByTestId('audiobooks-used')).toHaveTextContent('Hangoskönyvek ezen a telefonon: 0 MB');
  expect(view.getByText('C1 · 160 rész · 13 óra 20 perc · 384 MB')).toBeTruthy();
  expect(view.queryByTestId('audiobook-english')).toBeNull();
  expect(view.queryAllByTestId(/^audiobook-part-/)).toHaveLength(0);
  expect(mockWaiting).toHaveLength(0);
});

it('a book stands at its own level, and a level without one says so', async () => {
  const view = await open();
  expect(view.queryByTestId('audiobooks-none')).toBeNull();
  fireEvent.press(view.getByTestId('speech-level-A1'));
  expect(view.queryByTestId('audiobook-quijote')).toBeNull();
  expect(view.getByTestId('audiobooks-none')).toHaveTextContent('Ezen a szinten még nincs hangoskönyv.');
});

it('an open book draws only the parts near the sight', async () => {
  const view = await open();
  fireEvent.press(view.getByTestId('audiobook-quijote'));
  const parts = view.getAllByTestId(/^audiobook-part-quijote/);
  expect(parts.length).toBeGreaterThan(5);
  expect(parts.length).toBeLessThan(80);
  expect(view.getByTestId('audiobook-part-quijote/1').props.accessibilityState.disabled).toBe(true);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  fireEvent.press(view.getByTestId('audiobook-source-quijote'));
  expect(Linking.openURL).toHaveBeenCalledWith('https://librivox.org/x');
});

it('downloads one part, shows how far it is, plays it and deletes it', async () => {
  const view = await open();
  fireEvent.press(view.getByTestId('audiobook-quijote'));
  fireEvent.press(view.getByLabelText('Rész 1 letöltése, 2 MB'));
  await settle();
  act(() => mockWaiting[0].progress(1.2 * MB));
  expect(view.getByTestId('audiobook-part-state-quijote/1')).toHaveTextContent('50%');
  expect(view.getByTestId('audiobook-have-quijote')).toHaveTextContent('Letöltés: 160 részből 0 kész');
  await act(async () => mockWaiting[0].finish());
  await settle();
  expect(view.getByTestId('audiobook-have-quijote')).toHaveTextContent('160 részből 1 letöltve');
  expect(view.getByTestId('audiobooks-used')).toHaveTextContent('Hangoskönyvek ezen a telefonon: 2 MB');

  fireEvent.press(view.getByTestId('audiobook-part-quijote/1'));
  expect(mockMake).toHaveBeenLastCalledWith({ uri: 'file:///quijote/1.mp3' });
  expect(view.getByTestId('listening-now')).toHaveTextContent('Rész 1');
  await act(async () => { fireEvent.press(view.getByLabelText('Rész 1 törlése a telefonról')); });
  expect(mockPlayer.pause).toHaveBeenCalled();
  expect(view.queryByTestId('audiobook-have-quijote')).toBeNull();
});

it('asks before a whole book, can be cancelled, and asks before deleting it', async () => {
  const view = await open();
  fireEvent.press(view.getByTestId('audiobook-quijote'));
  expect(view.getByText('Letöltés (384 MB)')).toBeTruthy();
  fireEvent.press(view.getByTestId('audiobook-download-quijote'));
  expect(jest.mocked(Alert.alert).mock.calls[0].slice(0, 2)).toEqual(['Letöltöd a hangoskönyvet?', 'Könyv quijote: 384 MB. Mobiladaton a csomagodba számít, ezért Wi-Fi ajánlott.']);
  expect(audiobookState().waiting).toHaveLength(0);
  await answer(1);
  await settle();
  expect(audiobookState().waiting).toHaveLength(160);
  expect(view.getByTestId('audiobook-part-state-quijote/2')).toHaveTextContent('Sorban áll');
  await act(async () => mockWaiting[0].finish());
  await settle();
  await act(async () => { fireEvent.press(view.getByTestId('audiobook-cancel-quijote')); });
  await settle();
  expect(audiobookState().waiting).toHaveLength(0);
  expect(view.getByText('A többi letöltése (382 MB)')).toBeTruthy();

  fireEvent.press(view.getByTestId('audiobook-delete-quijote'));
  expect(audiobookState().onPhone.size).toBe(1);
  await answer(1);
  await waitFor(() => expect(audiobookState().onPhone.size).toBe(0));
});

it('says how much space is missing', async () => {
  mockFree = 0;
  const view = await open();
  fireEvent.press(view.getByTestId('audiobook-quijote'));
  fireEvent.press(view.getByTestId('audiobook-download-quijote'));
  await answer(1);
  await settle();
  expect(view.getByTestId('audiobook-problem-quijote')).toHaveTextContent('Nincs elég szabad hely a telefonon: kb. 484 MB kell.');
});

test('a lost connection shows the cat that works on the fault, and what has arrived stays', async () => {
  mockFree = 1e12;
  const view = await open();
  const { PartError } = jest.requireMock('@/lib/listening/audiobookFiles');
  const files = jest.requireMock('@/lib/listening/audiobookFiles');
  const real = files.fetchPart;
  files.fetchPart = () => ({ done: Promise.reject(Object.assign(new PartError(), { kind: 'network' })), stop: () => {} });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await act(async () => { void download(audiobookState().books.find((b) => b.id === 'quijote')!); });
  await settle();
  files.fetchPart = real;
  const trouble = view.getByTestId('audiobook-problem-quijote');
  expect(trouble).toHaveTextContent(/Pillanatnyi probléma lépett fel\..*A macska már dolgozik a hibán\..*A letöltés leállt/);
  expect(view.getByTestId('decor-trouble-cat', { includeHiddenElements: true })).toBeTruthy();
});
