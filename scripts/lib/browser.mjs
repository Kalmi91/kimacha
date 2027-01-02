// Headless Chrome over CDP for the browser checks (scripts/skew-check.mjs, scripts/release-check.mjs), without a dependency:
// Node 22's own WebSocket talks to the browser.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

/** The check itself could not run: no verdict on the app. */
export class CheckError extends Error {}

/** Project rule: a browser test is silent, set up before the page loads. */
export const SPEECH_MUTE =
  "(()=>{const s=window.speechSynthesis;if(!s)return;s.speak=(u)=>setTimeout(()=>u.dispatchEvent(new Event('end')),0);})()";

function findChrome() {
  const found = CHROME_CANDIDATES.find(isFile);
  if (!found) throw new CheckError('no Chrome (set CHROME_PATH)');
  return found;
}

export async function launchChrome() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kimacha-chrome-'));
  const proc = spawn(
    findChrome(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--remote-allow-origins=*',
      `--user-data-dir=${userDir}`,
      '--no-first-run',
      '--disable-component-update', // a new certificate list in the middle of a run cuts the open downloads (ERR_CERT_VERIFIER_CHANGED)
      '--no-default-browser-check',
      '--disable-gpu',
      '--disable-extensions',
      '--mute-audio',
      ...(process.env.CI ? ['--no-sandbox'] : []),
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const stop = () => {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    else proc.kill('SIGKILL');
    try {
      fs.rmSync(userDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      /* the temp folder may stay because of a lock */
    }
  };
  try {
    const portFile = path.join(userDir, 'DevToolsActivePort');
    let port = 0;
    for (let i = 0; i < 600 && !port; i++) {
      await sleep(100);
      try {
        // Chrome may still be writing it (EBUSY on Windows), the next round reads it again
        if (isFile(portFile)) port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]) || 0;
      } catch {
        /* not ready yet */
      }
    }
    if (!port) throw new CheckError('Chrome did not start (no DevToolsActivePort)');
    let wsUrl = '';
    for (let i = 0; i < 50 && !wsUrl; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      } catch {
        /* not up yet */
      }
      if (!wsUrl) await sleep(100);
    }
    if (!wsUrl) throw new CheckError('no page target in Chrome');
    return { wsUrl, stop };
  } catch (e) {
    stop();
    throw e;
  }
}

export function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
    }
  };
  const ready = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new CheckError('CDP WebSocket error'));
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const myId = ++id;
      pending.set(myId, { resolve, reject });
      ws.send(JSON.stringify({ id: myId, method, params }));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
    return () => listeners.set(method, listeners.get(method).filter((f) => f !== fn));
  };
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { ready, send, on, evaluate, close: () => ws.close() };
}

// ---------------------------------------------------------------------------------------------
// Code run on the page (passed as text, so it cannot use the module's variables)

export async function pageSettle(quietMs, maxMs) {
  const t0 = performance.now();
  let last = performance.now();
  const mo = new MutationObserver(() => {
    last = performance.now();
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  try {
    while (performance.now() - t0 < maxMs) {
      await new Promise((r) => setTimeout(r, 50));
      if (performance.now() - last >= quietMs) break;
    }
  } finally {
    mo.disconnect();
  }
}

// the centre of the target (scrolled into view), by testID or CSS selector; null if it is not there or not visible
export function pageFindTarget(spec) {
  const el = document.querySelector(spec.css ?? `[data-testid="${spec.testId}"]`);
  if (!el || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
