/**
 * @jest-environment node
 */
import { handleUpdates } from '../../../cloud/updates';

const KEY = 'k'.repeat(40);
const HASH = 'a'.repeat(64);
let stored: Record<string, string>;
const get = jest.fn(async (key: string) => {
  const text = stored[key];
  return text === undefined ? null : { body: text, size: text.length, text: async () => text, httpMetadata: key.includes('manifest') ? { contentEncoding: 'br' } : {} };
});
const env = { BOOKS: { get }, UPDATE_KEY: KEY } as unknown as Parameters<typeof handleUpdates>[1];
const ask = (path: string, headers: Record<string, string> = {}, init: RequestInit = {}) =>
  handleUpdates(new Request(`https://app.kimacha.com${path}`, { ...init, headers: { 'Kimacha-Update-Key': KEY, ...headers } }), env);

beforeEach(() => {
  get.mockClear();
  stored = {
    'app/native.json': '{"versionCode":166}',
    'app/index.json': 'private',
    'app/js/165.json': '{"id":"new","at":"2026-12-25T00:00:00.000Z"}',
    'app/js/new/manifest.json': 'manifest',
    [`app/file/${HASH}`]: 'asset',
    'app/apk/166/0': 'piece',
  };
});

it('without the right key nothing is given and the bucket is not read', async () => {
  for (const key of ['', 'x'.repeat(40)]) for (const path of ['/updates/native', '/updates/js', `/updates/file/${HASH}`, '/updates/apk/166/0']) {
    expect((await ask(path, { 'Kimacha-Update-Key': key }))?.status).toBe(404);
  }
  expect((await handleUpdates(new Request('https://app.kimacha.com/updates/native', { headers: { 'Kimacha-Update-Key': '' } }), { ...env, UPDATE_KEY: undefined }))?.status).toBe(404);
  expect(get).not.toHaveBeenCalled();
});

it('with the key the files come, and never into a cache', async () => {
  for (const [path, body] of [['/updates/native', '{"versionCode":166}'], [`/updates/file/${HASH}`, 'asset'], ['/updates/apk/166/0', 'piece']]) {
    const res = (await ask(path))!;
    expect(await res.text()).toBe(body);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  }
});

it('nothing else of the bucket can be read', async () => {
  for (const path of ['/updates/', '/updates/index.json', '/updates/js/165.json', '/updates/apk/166/..%2f..%2findex.json', '/updates/file/abc']) expect((await ask(path))?.status).toBe(404);
  expect((await ask('/updates/native', {}, { method: 'POST' }))?.status).toBe(405);
  expect(await ask('/api/board')).toBeNull();
});

it('the update of the build is offered until the phone runs it', async () => {
  const res = (await ask('/updates/js', { 'Expo-Runtime-Version': '165', 'Expo-Current-Update-ID': 'old' }))!;
  expect(await res.text()).toBe('manifest');
  expect(res.headers.get('expo-protocol-version')).toBe('1');
  expect(res.headers.get('Content-Encoding')).toBe('br');
  expect((await ask('/updates/js', { 'Expo-Runtime-Version': '165', 'Expo-Current-Update-ID': 'NEW' }))?.status).toBe(204);
  expect((await ask('/updates/js', { 'Expo-Runtime-Version': '164' }))?.status).toBe(204);
  expect((await ask('/updates/js', { 'Expo-Runtime-Version': '../x' }))?.status).toBe(400);
});

it('an update that was taken back sends the phone to what is inside the APK, once', async () => {
  stored['app/js/165.json'] = '{"id":null,"at":"2026-12-26T00:00:00.000Z"}';
  const headers = { 'Expo-Runtime-Version': '165', 'Expo-Embedded-Update-ID': 'inside' };
  const res = (await ask('/updates/js', { ...headers, 'Expo-Current-Update-ID': 'new' }))!;
  expect(res.headers.get('Content-Type')).toBe('multipart/mixed; boundary=kimacha');
  expect(await res.text()).toContain('{"type":"rollBackToEmbedded","parameters":{"commitTime":"2026-12-26T00:00:00.000Z"}}');
  expect((await ask('/updates/js', { ...headers, 'Expo-Current-Update-ID': 'inside' }))?.status).toBe(204);
});
