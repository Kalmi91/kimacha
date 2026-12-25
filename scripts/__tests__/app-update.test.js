const { deflateRawSync } = require('node:zlib');
const { cut, manifestOf, assetsToSend, enterUpdate, unused, whyNotJs, readZipEntry } = require('../lib/appUpdate.cjs');

const asset = (md5) => ({ md5, sha256: '00'.repeat(32), ext: 'png' });

test('an APK is cut into pieces that cover it', () => {
  expect(cut(95, 40)).toEqual([{ start: 0, bytes: 40 }, { start: 40, bytes: 40 }, { start: 80, bytes: 15 }]);
  expect(cut(80, 40)).toHaveLength(2);
});

test('a file is read out of an APK', () => {
  const name = Buffer.from('assets/app.config');
  const data = deflateRawSync(Buffer.from('{"a":1}'));
  const local = Buffer.alloc(30);
  local.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.set([0x50, 0x4b, 5, 6]);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  const zip = Buffer.concat([local, name, data, entry, name, end]);
  expect(readZipEntry(zip, 'assets/app.config').toString()).toBe('{"a":1}');
  expect(() => readZipEntry(zip, 'x')).toThrow('no x');
});

test('the manifest names an asset by its md5 and proves it by its sha256', () => {
  const m = manifestOf({ runtime: '165', launch: { ...asset('l'), ext: 'bundle' }, assets: [asset('a')], expoClient: { name: 'Kimacha' }, baseUrl: 'https://x/updates' });
  expect(m.assets[0]).toEqual({ key: 'a', contentType: 'image/png', fileExtension: '.png', hash: 'A'.repeat(43), url: `https://x/updates/file/${'00'.repeat(32)}` });
  expect(m.launchAsset).toMatchObject({ key: 'l', contentType: 'application/javascript' });
  expect(m).toMatchObject({ runtimeVersion: '165', extra: { expoClient: { name: 'Kimacha' } } });
});

test('only what is not in the APK is sent; an asset an update went without is sent again later', () => {
  let notebook = { files: {}, apks: { 165: { present: ['a', 'b'] } }, updates: {} };
  expect(assetsToSend([asset('a'), asset('new')], notebook.apks[165].present).map((x) => x.md5)).toEqual(['new']);
  notebook = enterUpdate(notebook, '165', { id: '1', files: ['f1'], assets: [asset('a'), asset('new')] });
  expect(assetsToSend([asset('a'), asset('b')], notebook.apks[165].present).map((x) => x.md5)).toEqual(['b']);
});

test('the last two updates and the newest APK are kept', () => {
  let notebook = { files: { 'app/apk/165/0': 1, 'app/apk/166/0': 1, f1: 1, f2: 1, f3: 1 }, apks: { 165: { present: [] }, 166: { present: [] } }, updates: {} };
  for (const n of [1, 2, 3]) notebook = enterUpdate(notebook, '166', { id: String(n), files: [`f${n}`], assets: [] });
  expect(unused(notebook)).toEqual(['app/apk/165/0', 'f1']);
});

test('a native change, or another set of keys than the APK had, does not go out as a JS update', () => {
  const apk = { fingerprint: 'x', env: ['EXPO_PUBLIC_A'] };
  expect(whyNotJs(apk, { fingerprint: 'x', env: ['EXPO_PUBLIC_A'] })).toEqual([]);
  expect(whyNotJs(apk, { fingerprint: 'y', env: [] })).toHaveLength(2);
  expect(whyNotJs(apk, { fingerprint: 'x', env: ['EXPO_PUBLIC_A', 'EXPO_PUBLIC_B'] })).toHaveLength(1);
});
