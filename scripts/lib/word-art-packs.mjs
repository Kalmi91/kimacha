// The looks' own word pictures (assets/word-art/<look>/<n>/<key>.webp) for the web build. Cloudflare stops at 20,000 files per version
// and 25 MiB per file: one file per picture passes the first, a bundled module per picture the second. So the pictures go into packs
// of about 35, <dist>/word-art-packs/<look>-<n>.bin, which the Worker (cloud/wordArt.ts) cuts single pictures from, and the app gets
// the list of keys as <dist>/content/word-art.json (data/wordArtLooks.web.ts).
// A pack: 4 bytes, the length of its index; the index, JSON { key: [start, length] }; the pictures.
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { basename, join } from 'path';

const PACKS = 200;

/** A key's pack hangs on the key alone: new pictures do not move the old ones, so a tab opened before a deploy still finds them. */
function packOf(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
  return h % PACKS;
}

function buildPack(files) {
  const index = {};
  let at = 0;
  for (const { key, data } of files) {
    index[key] = [at, data.length];
    at += data.length;
  }
  const head = Buffer.from(JSON.stringify(index));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, ...files.map((f) => f.data)]);
}

/** Writes the packs and the list of keys for every look folder but Rooftop-night's, whose pictures are in the bundle. */
export function writeWordArtPacks(root, dist) {
  const art = join(root, 'assets', 'word-art');
  const out = join(dist, 'word-art-packs');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const looks = {};
  for (const look of readdirSync(art, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'rooftop').map((d) => d.name).sort()) {
    const files = readdirSync(join(art, look), { recursive: true }).filter((f) => f.endsWith('.webp'))
      .map((f) => {
        const newer = join(root, 'assets', 'word-art-newer', look, basename(f)); // data/wordArtNewer.ts
        return { key: basename(f, '.webp'), data: readFileSync(existsSync(newer) ? newer : join(art, look, f)) };
      })
      .sort((a, b) => (a.key < b.key ? -1 : 1));
    const packs = Array.from({ length: PACKS }, () => []);
    const hash = createHash('sha256');
    for (const f of files) {
      packs[packOf(f.key)].push(f);
      hash.update(f.key).update(f.data);
    }
    packs.forEach((pack, n) => pack.length && writeFileSync(join(out, `${look}-${n}.bin`), buildPack(pack)));
    looks[look] = { v: hash.digest('hex').slice(0, 8), keys: files.map((f) => f.key) };
  }
  // every look draws the same words: one list, and per look only what it does not have yet
  const all = [...new Set(Object.values(looks).flatMap((l) => l.keys))];
  const packs = Array.from({ length: PACKS }, () => []);
  for (const key of all) packs[packOf(key)].push(key);
  const list = { packs: packs.map((p) => p.join(' ')), looks: {} };
  for (const [look, { v, keys }] of Object.entries(looks)) {
    const own = new Set(keys);
    list.looks[look] = { v, missing: all.filter((k) => !own.has(k)).join(' ') };
  }
  writeFileSync(join(dist, 'content', 'word-art.json'), JSON.stringify(list));
  return Object.fromEntries(Object.entries(looks).map(([look, { keys }]) => [look, keys.length]));
}

/** One picture for the scripts' own small servers, as the Worker does it; null for any other address. */
export function readWordArt(dist, pathname) {
  const m = /^\/word-art\/([a-z]+)\/(\d+)\/([a-z0-9-]+)\.webp$/.exec(pathname);
  const file = m && join(dist, 'word-art-packs', `${m[1]}-${m[2]}.bin`);
  if (!file || !existsSync(file)) return null;
  const pack = readFileSync(file);
  const start = 4 + pack.readUInt32LE(0);
  const at = JSON.parse(pack.subarray(4, start).toString())[m[3]];
  return at ? pack.subarray(start + at[0], start + at[0] + at[1]) : null;
}
