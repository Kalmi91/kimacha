// The update server of the emulator check: the live one's own code (cloud/updates.ts) over a bucket that is a Map.
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

import { PORT, TEST_KEY } from './build.mjs';

const { cut, packJs, readZipEntry, sha256 } = createRequire(import.meta.url)('../lib/appUpdate.cjs');
const BASE_URL = `http://10.0.2.2:${PORT}/updates`;

/** cloud/updates.ts with what it imports, all as plain modules in one folder (Node resolves neither './logic' nor TypeScript). */
async function loadHandler(root) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'updates-'));
  const done = new Map(); // .ts file -> its name in `dir`
  const add = (file) => {
    if (done.has(file)) return done.get(file);
    const name = `${done.size}-${path.basename(file, '.ts')}.mjs`;
    done.set(file, name);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
    fs.writeFileSync(path.join(dir, name), outputText.replace(/(from\s*)(['"])(\.[^'"]*|@\/[^'"]*)\2/g, (_, from, q, spec) => {
      const target = spec.startsWith('@/') ? path.join(root, spec.slice(2)) : path.resolve(path.dirname(file), spec);
      return `${from}${q}./${add(`${target}.ts`)}${q}`;
    }));
    return name;
  };
  const entry = add(path.join(root, 'cloud', 'updates.ts'));
  return (await import(pathToFileURL(path.join(dir, entry)).href)).handleUpdates;
}

export async function startUpdateServer(root) {
  const handleUpdates = await loadHandler(root);
  const files = new Map(); // key -> { data } or { path }, and the encoding
  const asked = []; // { url, running: the update the app says it runs }
  let last = Date.now();
  const read = (f) => f.data ?? fs.readFileSync(f.path);
  const bucket = {
    async get(key) {
      const f = files.get(key);
      if (!f) return null;
      const data = read(f);
      return { body: data, size: data.length, text: async () => data.toString('utf8'), httpMetadata: { contentEncoding: f.encoding } };
    },
  };
  const server = http.createServer(async (req, res) => {
    asked.push({ url: req.url, running: req.headers['expo-current-update-id']?.toLowerCase() });
    last = Date.now();
    try {
      const answer = await handleUpdates(new Request(`http://10.0.2.2:${PORT}${req.url}`, { method: req.method, headers: req.headers }), { BOOKS: bucket, UPDATE_KEY: TEST_KEY });
      res.writeHead(answer?.status ?? 503, Object.fromEntries(answer?.headers ?? []));
      res.end(answer?.body ? Buffer.from(await answer.arrayBuffer()) : undefined);
    } catch (e) {
      console.log(`update server: ${req.url}: ${e}`);
      res.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => server.on('error', reject).listen(PORT, '0.0.0.0', resolve));

  return {
    asked,
    idleSince: () => Date.now() - last,
    clear: () => files.clear(),
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }),
    /** What `scripts/app-update.mjs js` does, for a phone with the app `apk`. */
    offerJs(out, apk) {
      const zip = fs.readFileSync(apk);
      const expoClient = JSON.parse(readZipEntry(zip, 'assets/app.config').toString('utf8'));
      const runtime = String(expoClient.android.versionCode);
      const present = JSON.parse(readZipEntry(zip, 'assets/app.manifest').toString('utf8')).assets.map((asset) => asset.packagerHash);
      const { manifest, files: packed } = packJs({ out, runtime, expoClient, baseUrl: BASE_URL, present });
      for (const f of packed) files.set(f.key, f);
      files.set(`app/js/${runtime}.json`, { data: Buffer.from(JSON.stringify({ id: manifest.id, at: manifest.createdAt })) });
      return { id: manifest.id, runtime, files: packed.length };
    },
    /** What `scripts/app-update.mjs apk` does. */
    offerApk(apk) {
      const zip = fs.readFileSync(apk);
      const { version, android } = JSON.parse(readZipEntry(zip, 'assets/app.config').toString('utf8'));
      const parts = cut(zip.length, 40e6).map(({ start, bytes }) => zip.subarray(start, start + bytes));
      parts.forEach((data, i) => files.set(`app/apk/${android.versionCode}/${i}`, { data }));
      files.set('app/native.json', { data: Buffer.from(JSON.stringify({ versionCode: android.versionCode, version, parts: parts.map((data) => ({ bytes: data.length, sha256: sha256(data) })) })) });
      return android.versionCode;
    },
  };
}
