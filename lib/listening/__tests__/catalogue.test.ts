import { allowedAddress, bookTracks, catalogueText, mergeCatalogue, parseCatalogue, partKey, partUrl, type Audiobook } from '../catalogue';

const HERE = 'https://books.example.com/k/catalogue.json';
const part = (id: string, more: object = {}) => ({ id, title: `Part ${id}`, file: `quijote/${id}.mp3`, bytes: 1000, durationSec: 300, ...more });
const book = (more: object = {}) => ({ id: 'quijote', lang: 'es', level: 'C1', title: 'Don Quijote', author: 'Cervantes', reader: 'R', source: 'https://librivox.org/x', parts: [part('1'), part('2')], ...more });
const parse = (books: unknown[], more: object = {}) => parseCatalogue(JSON.stringify({ version: 1, baseUrl: 'https://cdn.example.com/b/', books, ...more }), HERE);
const usable = (more: object) => parse([book(more)])!.books.length === 1;

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('reads a good catalogue, and its own kept form', () => {
  const catalogue = parse([book()])!;
  expect(catalogue.baseUrl).toBe('https://cdn.example.com/b');
  expect(partUrl(catalogue, catalogue.books[0].parts[1])).toBe('https://cdn.example.com/b/quijote/2.mp3');
  expect(parseCatalogue(catalogueText(catalogue), HERE)).toEqual(catalogue);
});

it('an empty base address is the folder of the catalogue', () => {
  expect(parse([book()], { baseUrl: '' })!.baseUrl).toBe('https://books.example.com/k');
});

it('refuses what is not a catalogue', () => {
  expect(parseCatalogue('<html>', HERE)).toBeNull();
  expect(parseCatalogue('null', HERE)).toBeNull();
  expect(parse([book()], { version: 2 })).toBeNull();
  expect(parse([book()], { books: {} })).toBeNull();
  for (const baseUrl of ['http://cdn.example.com', 'file:///data', 'https://a.com/../b', 'https://a.com/?x=', 'https://u:p@a.com', 5]) expect(parse([book()], { baseUrl })).toBeNull();
});

it('allows only https, and this computer in a development build', () => {
  expect(allowedAddress('https://a.com/c.json', false)).toBe(true);
  expect(allowedAddress('http://a.com/c.json', true)).toBe(false);
  expect(allowedAddress('http://localhost:8099/c.json', true)).toBe(true);
  expect(allowedAddress('http://localhost:8099/c.json', false)).toBe(false);
  expect(allowedAddress('http://localhost.evil.com/c.json', true)).toBe(false);
  expect(allowedAddress('', true)).toBe(false);
});

it('leaves a broken book out and keeps the others', () => {
  const books = parse([book({ id: 'bad', parts: [] }), null, 7, book(), book({ title: 'Twice' })])!.books;
  expect(books.map((one) => one.title)).toEqual(['Don Quijote']);
});

it.each([
  ['level', { level: 'Z9' }], ['language', { lang: 'fr' }], ['title', { title: '  ' }], ['no parts', { parts: undefined }],
  ['size 0', { parts: [part('1', { bytes: 0 })] }], ['half a byte', { parts: [part('1', { bytes: 1.5 })] }], ['huge', { parts: [part('1', { bytes: 1e12 })] }],
  ['length', { parts: [part('1', { durationSec: -1 })] }], ['the same part twice', { parts: [part('1'), part('1')] }], ['checksum', { parts: [part('1', { sha256: 'x' })] }],
])('refuses a book with a wrong %s', (_, more) => {
  expect(usable(more)).toBe(false);
});

it.each(['..', '../x', 'a/b', 'a\\b', '.hidden', 'a.b', 'A', '', 'a\n', 'a'.repeat(81), 'a%2fb', 5, null])('no name on the phone is made of %j', (id) => {
  expect(usable({ id })).toBe(false);
  expect(usable({ parts: [part('1', { id })] })).toBe(false);
});

it.each(['../x.mp3', 'a/../../x.mp3', '/etc/x.mp3', 'https://evil.com/x.mp3', '//evil.com/x.mp3', 'a\\x.mp3', 'x.exe', 'x.mp3?y', 'x.mp3\n', '%2e%2e/x.mp3', '.x.mp3'])('refuses the file %j', (file) => {
  expect(usable({ parts: [part('1', { file })] })).toBe(false);
});

it('drops a source that is not a web page, and control characters of a text', () => {
  const one = parse([book({ source: 'javascript:alert(1)', author: 'A\u202eB\u0000' })])!.books[0];
  expect(one).toMatchObject({ source: '', author: 'A B' });
});

it('keeps a dropped book only while it is on the phone', () => {
  const old = parse([book(), book({ id: 'other' })])!;
  const fresh = parse([book({ id: 'new' })])!;
  const ids = (onPhone: (b: Audiobook) => boolean) => mergeCatalogue(fresh, old, onPhone).books.map((b) => b.id);
  expect(ids((b) => b.id === 'other')).toEqual(['new', 'other']);
  expect(ids(() => false)).toEqual(['new']);
  expect(mergeCatalogue(fresh, null, () => true).books).toHaveLength(1);
});

it('queues only what is on the phone and marks the holes', () => {
  const one = parse([book({ parts: ['1', '2', '3', '4', '5'].map((id) => part(id)) })])!.books[0];
  const have = new Set(['1', '2', '4', '5']);
  const tracks = bookTracks(one, (p) => (have.has(p.id) ? `file:///${p.id}` : null));
  expect(tracks.map((t) => [t.id, t.stopAfter ?? false])).toEqual([[partKey('quijote', '1'), false], ['quijote/2', true], ['quijote/4', false], ['quijote/5', false]]);
  expect(tracks[0]).toMatchObject({ bookTitle: 'Don Quijote', level: 'C1', source: { kind: 'file', uri: 'file:///1' } });
});
