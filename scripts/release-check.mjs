#!/usr/bin/env node
/**
 * release-check.mjs, does this web release work for a learner, also when the server does not.
 *
 * It runs the exported site on the real Worker (`wrangler dev`: the same code, routes and database as live, all local) and
 * drives it in headless Chrome:
 *   first-visit   the onboarding, the first word, every tab, a grammar lesson; no error on the way
 *   account       create an account, learn a word, reload, then sign in from a clean browser: the word is still learned
 *   small-screen  the how-to video fails on a small phone: Skip can still be tapped (PR 452)
 *   packs-*       the lesson files fail / never answer: "Try again" shows up in time and works (the endless "Loading...")
 *   progress-*    the same for the saved progress of a signed-in learner
 *   api-silent    the whole API never answers: a visitor can learn anyway
 *
 *   node scripts/release-check.mjs                      dist/ of this checkout
 *   node scripts/release-check.mjs --dist <dir>         another export (it needs content/*.json, scripts/build-web-content.mjs)
 *   node scripts/release-check.mjs --only account,packs-silent
 *   node scripts/release-check.mjs --url https://app.kimacha.com --dist dist
 *                                                       after a deploy: the live site serves the bundle of dist/, and a first
 *                                                       visit works. It writes nothing: no account, no visit counted.
 *
 * Exit: 0 the release works, 1 it does not, 2 the check itself could not run. A failure leaves a picture in ui-shots/.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CheckError, connectCdp, isFile, launchChrome, pageFindTarget, pageSettle, sleep, SPEECH_MUTE } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'ui-shots');
const PHONE = { width: 412, height: 915 };
const SMALL_PHONE = { width: 360, height: 640 };
// a learner in front of a spinner: after this long there has to be a way on (the app's own limit is shorter)
const PATIENCE_MS = 30_000;
const STEP_MS = 30_000;
const JOBS = 3;
const ROLLBACK = 'the live site is broken, take the deploy back: cd cloud && npx wrangler rollback';
const ENTRY = /\/_expo\/static\/js\/web\/entry-[0-9a-f]+\.js/;

function parseArgs(argv) {
  const o = { dist: path.join(ROOT, 'dist'), url: null, only: null };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i + 1];
    if (!['--dist', '--url', '--only'].includes(argv[i])) throw new CheckError(`unknown option: ${argv[i]}`);
    if (value === undefined) throw new CheckError(`${argv[i]}: missing value`);
    if (argv[i] === '--dist') o.dist = path.resolve(value);
    else if (argv[i] === '--url') o.url = value.replace(/\/+$/, '');
    else o.only = value.split(',');
    i++;
  }
  return o;
}

// ---------------------------------------------------------------------------------------------
// The site: the Worker with a fresh local database

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function startWorker(dist) {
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

// ---------------------------------------------------------------------------------------------
// One browser

// The element can be tapped where it stands: inside the window, and nothing lies over it.
function pageTappable(testId) {
  const el = document.querySelector(`[data-testid="${testId}"]`);
  if (!el || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return false;
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!top && (el.contains(top) || top.contains(el));
}

const js = (fn, ...args) => `(${fn})(${args.map((a) => JSON.stringify(a)).join(', ')})`;
const has = (testId) => `!!document.querySelector('[data-testid="${testId}"]')`;

async function openBrowser(base, viewport) {
  const chrome = await launchChrome();
  const cdp = connectCdp(chrome.wsUrl);
  const page = { errors: [], faults: [] };

  // faults: [{ path: RegExp, how: 'silent' | 500 | 'offline' }], the first match counts. Only the site itself is reached; the
  // video host and the rest of the internet are offline, so the result does not depend on them.
  const answer = (p) => {
    const { origin, pathname } = new URL(p.request.url);
    const { requestId } = p;
    if (origin !== new URL(base).origin) return cdp.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
    const fault = page.faults.find((f) => f.path.test(pathname));
    if (!fault) return cdp.send('Fetch.continueRequest', { requestId });
    if (fault.how === 'silent') return undefined; // never answered: the browser waits
    if (fault.how === 'offline') return cdp.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
    return cdp.send('Fetch.fulfillRequest', { requestId, responseCode: fault.how, body: '' });
  };

  try {
    await cdp.ready;
    cdp.on('Runtime.exceptionThrown', (p) => page.errors.push(String(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 300)));
    cdp.on('Fetch.requestPaused', (p) => void answer(p)?.catch(() => {}));
    for (const domain of ['Page', 'Runtime']) await cdp.send(`${domain}.enable`);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: SPEECH_MUTE });
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: true });
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
  } catch (e) {
    chrome.stop();
    throw e;
  }

  page.eval = cdp.evaluate;
  /** Waits until the expression is true; fails with `what` when it stays false. */
  page.until = async (expr, what, ms = STEP_MS) => {
    for (const end = Date.now() + ms; ; await sleep(100)) {
      // while a page loads there is nothing to ask
      const value = await cdp.evaluate(expr).catch(() => null);
      if (value) return value;
      if (Date.now() > end) throw new Error(`${what} (waited ${ms / 1000} s)`);
    }
  };
  page.settle = () => cdp.evaluate(js(pageSettle, 300, 6000)).catch(() => {});
  page.tapSpec = async (spec, name) => {
    await page.until(js(pageFindTarget, spec), `${name} is not on the screen`);
    // the place is read again once the page stands still: a tap on a moving button lands beside it
    await page.settle();
    const pos = await page.until(js(pageFindTarget, spec), `${name} is gone`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', { type, ...pos, button: 'left', clickCount: 1 });
    }
    await page.settle();
  };
  page.tap = (testId) => page.tapSpec({ testId }, testId);
  page.type = async (testId, text) => {
    await page.tap(testId);
    await cdp.send('Input.insertText', { text });
  };
  page.open = (pathname = '/') => cdp.send('Page.navigate', { url: base + pathname });
  /** A browser that has never been here, or the given localStorage. */
  page.reset = async (stored = {}) => {
    await page.open('/favicon.ico');
    await page.until(`location.pathname === '/favicon.ico' && document.readyState === 'complete'`, 'the site does not answer');
    await cdp.evaluate(`(localStorage.clear(), sessionStorage.clear(), Object.entries(${JSON.stringify(stored)}).forEach(([k, v]) => localStorage.setItem(k, v)))`);
  };
  page.shot = async (name) => {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, `release-${name}.png`), Buffer.from(data, 'base64'));
  };
  page.close = () => {
    cdp.close();
    chrome.stop();
  };
  return page;
}

// ---------------------------------------------------------------------------------------------
// The scenarios

const VISITED = { 'kimacha.cloud.visited': '1' };
const word = `document.querySelector('[data-testid="intro-word"]')?.textContent`;

// English speaker learning Hungarian: the pair most learners have.
async function onboard(page) {
  for (const id of ['onboarding-lang-en', 'onboarding-target-hu', 'onboarding-know-new', 'onboarding-theme-next']) await page.tap(id);
  await page.until(`${has('intro-word')} || ${has('learn-tip')}`, 'no first word after the onboarding');
  if (await page.eval(has('learn-tip'))) await page.tap('learn-tip-off');
}

async function firstVisit(page) {
  await page.reset();
  await page.open();
  await onboard(page);
  const first = await page.eval(word);
  await page.tap('intro-learned');
  await page.until(`${word} !== ${JSON.stringify(first)}`, 'the next word does not come');

  const tabs = await page.eval(`[...document.querySelectorAll('[role="tab"]')].map((e) => e.getAttribute('aria-label'))`);
  if (tabs.length < 5 || tabs.some((name) => !name)) throw new Error(`the tab bar is wrong: ${tabs.join(', ')}`);
  for (const name of tabs) {
    const css = `[role="tab"][aria-label=${JSON.stringify(name)}]`;
    await page.tapSpec({ css }, `the tab ${name}`);
    await page.until(`document.querySelector(${JSON.stringify(css)})?.getAttribute('aria-selected') === 'true'`, `the tab ${name} does not open`);
    if (await page.eval(has('app-trouble'))) throw new Error(`the tab ${name} crashed`);
    // a visited tab stays in the document under the open one: only a course that can be tapped counts
    if (await page.eval(js(pageTappable, 'grammar-level-buttons'))) {
      await page.tapSpec({ css: '[data-testid^="grammar-topic-"]:not([aria-disabled="true"])' }, 'the first grammar lesson');
      await page.until(`location.pathname.startsWith('/grammar/')`, 'the grammar lesson does not open');
      if (await page.eval(has('app-trouble'))) throw new Error('the grammar lesson crashed');
      await page.eval('history.back()');
      await page.until(has('grammar-level-buttons'), 'no way back from the grammar lesson');
      await page.settle();
    }
  }
}

async function account(page) {
  const name = `proba${Date.now().toString(36)}`;
  const pin = '482167';
  const signIn = async (button) => {
    await page.reset(VISITED);
    await page.open();
    await page.tap(button);
    await page.type('cloud-login-name', name);
    await page.type('cloud-login-pin', pin);
    await page.tap('cloud-login-submit');
  };
  const nextWord = async (when) => {
    await page.until(`!!${word}`, `no word ${when}`);
    if ((await page.eval(word)) === first) throw new Error(`the learned word is lost ${when}`);
  };

  await signIn('cloud-welcome-create');
  await onboard(page);
  const first = await page.eval(word);
  await page.tap('intro-learned');
  await page.until(`${word} !== ${JSON.stringify(first)}`, 'the next word does not come');
  // the upload runs every 5 s; what counts is what the server holds
  await page.until(
    `(async () => {
      const { token } = JSON.parse(localStorage.getItem('kimacha.cloud.session'));
      const { payload } = await (await fetch('/api/progress', { headers: { Authorization: 'Bearer ' + token } })).json();
      return !!payload && payload.includes('a1');
    })()`,
    'the progress did not reach the server',
  );
  await sleep(6000);

  await page.open();
  await nextWord('after a reload');
  await signIn('cloud-welcome-signin');
  await nextWord('after signing in on another device');
}

async function smallScreen(page) {
  await page.reset();
  await page.open();
  await page.tap('onboarding-video');
  await page.tap('howto-play');
  await page.until(has('howto-failed'), 'a video that does not load gives no message');
  await page.settle();
  if (!(await page.eval(js(pageTappable, 'howto-skip')))) throw new Error('Skip cannot be tapped after the video failed');
  await page.tap('howto-skip');
  await page.until(has('onboarding-lang-en'), 'Skip does not lead on');
}

/** The start meets a fault: the retry button comes in time, can be tapped, and works once the server is back. */
const recovers = (faultPath, how, stored) => async (page) => {
  await page.reset(stored);
  page.faults = [{ path: faultPath, how }];
  await page.open();
  // the learner's patience counts from the first thing on the screen: a slow test machine needs many seconds just to load the bundle
  await page.until(has('cloud-notice'), 'nothing on the screen while the app starts');
  await page.until(js(pageTappable, 'cloud-retry'), 'the learner is stuck: no "Try again" button', PATIENCE_MS);
  page.faults = [];
  await page.tap('cloud-retry');
  // a made-up session is refused by the server, so both ways end on a screen that leads on
  await page.until(`${has('onboarding-lang-en')} || ${has('cloud-welcome')}`, '"Try again" does not lead on');
};

async function apiSilent(page) {
  await page.reset();
  page.faults = [{ path: /^\/api\//, how: 'silent' }];
  await page.open();
  await onboard(page);
}

const PACKS = /^\/content\//;
const PROGRESS = /^\/api\/progress$/;
const SESSION = { ...VISITED, 'kimacha.cloud.session': JSON.stringify({ name: 'proba', token: 'x'.repeat(64) }) };

const SCENARIOS = {
  'first-visit': { run: firstVisit },
  account: { run: account },
  'small-screen': { run: smallScreen, viewport: SMALL_PHONE },
  'packs-silent': { run: recovers(PACKS, 'silent'), viewport: SMALL_PHONE },
  'packs-500': { run: recovers(PACKS, 500), viewport: SMALL_PHONE },
  'progress-silent': { run: recovers(PROGRESS, 'silent', SESSION), viewport: SMALL_PHONE },
  'progress-500': { run: recovers(PROGRESS, 500, SESSION), viewport: SMALL_PHONE },
  'progress-offline': { run: recovers(PROGRESS, 'offline', SESSION), viewport: SMALL_PHONE },
  'api-silent': { run: apiSilent },
};

async function runScenario(name, base, live) {
  const { run, viewport = PHONE } = SCENARIOS[name];
  const t0 = Date.now();
  const page = await openBrowser(base, viewport);
  let problem = null;
  try {
    // on the live site the visit is not counted and no crash report is sent
    if (live) page.faults = [{ path: /^\/api\/(event|crash)$/, how: 'offline' }];
    await run(page);
    if (page.errors.length) problem = `error on the page: ${page.errors[0]}`;
  } catch (e) {
    if (e instanceof CheckError) throw e;
    problem = [e.message, ...page.errors.slice(0, 1)].join('; error on the page: ');
  } finally {
    if (problem) await page.shot(name).catch(() => {});
    page.close();
  }
  console.log(`${problem ? 'FAIL' : 'ok  '} ${name}, ${Math.round((Date.now() - t0) / 1000)} s${problem ? `: ${problem}` : ''}`);
  return !problem;
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const names = opt.url ? ['first-visit'] : (opt.only ?? Object.keys(SCENARIOS));
  for (const n of names) if (!SCENARIOS[n]) throw new CheckError(`unknown scenario: ${n} (${Object.keys(SCENARIOS).join(', ')})`);
  const index = path.join(opt.dist, 'index.html');
  if (!isFile(index) || !fs.existsSync(path.join(opt.dist, 'content'))) throw new CheckError(`no web export with lesson packs in ${opt.dist}`);

  if (opt.url) {
    const built = fs.readFileSync(index, 'utf8').match(ENTRY)?.[0];
    // a deploy needs a moment to reach every edge
    let live = null;
    for (let i = 0; i < 6 && live !== built; i++) {
      if (i) await sleep(5000);
      const res = await fetch(`${opt.url}/`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) }).catch(() => null);
      live = res?.ok ? (await res.text()).match(ENTRY)?.[0] : 'no answer';
    }
    if (!built || live !== built) {
      console.log(`FAIL the live site does not serve this build (${live} instead of ${built})\n${ROLLBACK}`);
      process.exit(1);
    }
  }

  const site = opt.url ? { url: opt.url, stop: () => {} } : await startWorker(opt.dist);
  let failed = 0;
  try {
    const queue = [...names];
    // allSettled: a browser that could not start must not leave the others running
    const settled = await Promise.allSettled(
      Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
        for (let n = queue.shift(); n; n = queue.shift()) if (!(await runScenario(n, site.url, !!opt.url))) failed++;
      }),
    );
    const broken = settled.find((s) => s.status === 'rejected');
    if (broken && !failed) throw broken.reason;
  } finally {
    site.stop();
  }
  console.log(failed ? `release-check: ${failed} of ${names.length} failed, ${opt.url ? ROLLBACK : 'do not release'}` : `release-check: ${names.length} of ${names.length} ok`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(`release-check: ${e instanceof CheckError ? '' : 'unexpected error: '}${e.message}`);
  process.exit(2);
});
