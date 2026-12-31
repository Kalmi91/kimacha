// The web export on the real Worker (`wrangler dev`: the same code, routes and database as live) with a fresh local database, for
// scripts/release-check.mjs and scripts/skew-check.mjs. Needs `npm ci` in cloud/.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CheckError, isFile, sleep } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

/** Serves the web export in `dist` on the real Worker, everything local; resolves when it answers. */
export async function startWorker(dist) {
  const wrangler = path.join(ROOT, 'cloud', 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!isFile(wrangler)) throw new CheckError('no wrangler: run `npm ci` in cloud/');
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'release-check-'));
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  let log = '';
  const proc = spawn(
    process.execPath,
    [wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state, '--assets', dist],
    { cwd: path.join(ROOT, 'cloud'), stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } },
  );
  for (const stream of [proc.stdout, proc.stderr]) stream.on('data', (d) => (log = (log + d).slice(-4000)));
  const stop = () => {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else {
      try {
        process.kill(-proc.pid, 'SIGKILL');
      } catch {
        /* it is gone already */
      }
    }
    fs.rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  for (const end = Date.now() + 90_000; Date.now() < end && proc.exitCode === null; await sleep(300)) {
    const up = await fetch(`${url}/`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);
    if (up) return { url, stop };
  }
  stop();
  throw new CheckError(`the Worker did not start:\n${log}`);
}
