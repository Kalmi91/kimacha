#!/usr/bin/env node
/**
 * skew-check.mjs, the version-skew gate before a web deploy.
 *
 * A tab opened before a deploy keeps running the OLD bundle, but from the deploy on it fetches the NEW lesson packs
 * (lib/games/content/webPacks.ts asks for /content/<pack>.json with no-cache). 4.2.8 broke exactly there: the old bundle
 * read `options[correct]` on a new typed item that has no options, and the lesson crashed until the tab was closed.
 *
 * This script runs that pair on purpose: it opens the site as it is deployed now (the old bundle), answers its pack
 * requests with the packs about to be deployed, goes through the onboarding for every language pair and opens every
 * grammar lesson of every level. Any page error (uncaught exception, console error, failed load) fails the check.
 *
 *   node scripts/skew-check.mjs                    the live site + packs built from this checkout
 *   node scripts/skew-check.mjs --packs dist       packs already built (dist/content/*.json)
 *   node scripts/skew-check.mjs --url <base> --pairs en-es,es-en --limit 5 --jobs 2
 *   node scripts/skew-check.mjs --shard 1/4        every fourth pair, for parallel jobs (.github/workflows/smoke.yml)
 *   node scripts/skew-check.mjs --packs dist --local dist
 *                                                  this build plays the old tab too, on the local Worker: does the check still find its
 *                                                  way through the onboarding once this build is live. It broke at a release three times.
 *   node scripts/skew-check.mjs --packs dist --github
 *                                                  the deploy: when GitHub has checked this very commit against the bundle that is
 *                                                  live now, that result counts and nothing runs here
 *
 * It writes nothing to the live site: what the page would send (visit counters, crash reports) is answered here.
 *
 * Exit: 0 clean, 1 a lesson or the start broke (the deploy would break open tabs), 2 the check itself could not run.
 * Silent: speechSynthesis.speak is replaced before the app loads (project rule for browser tests).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CheckError, connectCdp, isFile, launchChrome, pageFindTarget, pageSettle, sleep, SPEECH_MUTE } from './lib/browser.mjs';
import { startWorker } from './lib/worker.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// the address players use; the old workers.dev one only shows a hand-over page and jumps here, which the check can miss
const DEFAULT_URL = 'https://app.kimacha.com';

// The one-time "Four new looks" sheet (components/LooksSheet.tsx, since 4.3.0) covers a returning user's first screen:
// set its once flag before the app loads. An older build does not know the flag.
const NO_LOOKS_SHEET = "try{localStorage.setItem('kimacha.looksSheetSeen','1');localStorage.setItem('kimacha.steps.code','no');localStorage.setItem('kimacha.steps.off','1')}catch(e){}";
// The page saves a guest's progress when it is left (lib/cloud/guestSave.ts), after the clear below: the next pair would open in the
// course of the one before instead of the onboarding. Removed before the app loads, as in scripts/web-keyboard-smoke.mjs.
const NO_GUEST_SAVE = "try{localStorage.removeItem('kimacha.cloud.guestProgress')}catch(e){}";

const REPO = 'Kalmi91/kimacha';
/** How many parallel jobs the check has on GitHub (the matrix in .github/workflows/smoke.yml; release-gate.test.mjs keeps them in step). */
export const GITHUB_PARTS = 4;
const ENTRY = /\/_expo\/static\/js\/web\/entry-([0-9a-f]+)\.js/;

const VIEWPORT = { width: 412, height: 915 };
// after this many broken lessons a pair stops: the deploy is already blocked, the rest would only cost time
const MAX_FAILS_PER_PAIR = 3;

// ---------------------------------------------------------------------------------------------
// Parameters and inputs

function parseArgs(argv) {
  const o = { url: (process.env.SKEW_URL || DEFAULT_URL).replace(/\/+$/, ''), packs: null, pairs: null, limit: Infinity, jobs: 3, shard: null, local: null, github: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = argv[++i];
      if (v === undefined) throw new CheckError(`${a}: missing value`);
      return v;
    };
    if (a === '--url') o.url = val().replace(/\/+$/, '');
    else if (a === '--packs') o.packs = path.resolve(val());
    else if (a === '--pairs') o.pairs = val().split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--limit') o.limit = Number(val());
    else if (a === '--jobs') o.jobs = Number(val());
    else if (a === '--local') o.local = path.resolve(val());
    else if (a === '--github') o.github = true;
    else if (a === '--shard') {
      const [index, of] = val().split('/').map(Number);
      if (!(index >= 1 && index <= of)) throw new CheckError('--shard: i/n, 1 <= i <= n');
      o.shard = { index, of };
    }
    else throw new CheckError(`unknown option: ${a}`);
  }
  if (!(o.limit > 0)) throw new CheckError('--limit must be a positive number');
  if (!(o.jobs >= 1)) throw new CheckError('--jobs must be at least 1');
  return o;
}

// the pairs the app offers, from lib/languages.ts (source-target)
function supportedPairs() {
  const src = fs.readFileSync(path.join(ROOT, 'lib', 'languages.ts'), 'utf8');
  const block = /export const supportedPairs[^=]*=\s*\[([\s\S]*?)\];/.exec(src)?.[1] ?? '';
  const pairs = [...block.matchAll(/\['(\w+)',\s*'(\w+)'\]/g)].map((m) => `${m[1]}-${m[2]}`);
  if (pairs.length === 0) throw new CheckError('no supportedPairs in lib/languages.ts');
  return pairs;
}

// the course tab's label in every UI language (lib/i18n/<lang>/common.ts, tabs.grammar): the tab button has no href and no testID
function courseTabLabels() {
  const dir = path.join(ROOT, 'lib', 'i18n');
  const labels = fs
    .readdirSync(dir)
    .map((lang) => path.join(dir, lang, 'common.ts'))
    .filter(isFile)
    .map((f) => /tabs: \{[^}]*?grammar: '([^']+)'/.exec(fs.readFileSync(f, 'utf8'))?.[1])
    .filter(Boolean);
  if (labels.length === 0) throw new CheckError('no tabs.grammar label in lib/i18n');
  return labels;
}

// pack name -> body (base64), from <dir>/content/*.json or <dir>/*.json
function loadPacks(dir) {
  const contentDir = fs.existsSync(path.join(dir, 'content')) ? path.join(dir, 'content') : dir;
  if (!fs.existsSync(contentDir)) throw new CheckError(`no pack folder: ${contentDir}`);
  const packs = new Map();
  for (const f of fs.readdirSync(contentDir)) {
    if (f.endsWith('.json')) packs.set(f.slice(0, -5), fs.readFileSync(path.join(contentDir, f)).toString('base64'));
  }
  if (packs.size === 0) throw new CheckError(`no packs in ${contentDir}`);
  return packs;
}

function buildPacks() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skew-packs-'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-web-content.mjs'), dir], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new CheckError('build-web-content.mjs failed');
  return dir;
}

// ---------------------------------------------------------------------------------------------
// Code run on the page (passed as text, so it cannot use the module's variables)

// the level buttons of the course tab (grammar-level-A1 ...)
function pageLevels() {
  return [...document.querySelectorAll('[data-testid^="grammar-level-"]')]
    .map((e) => e.getAttribute('data-testid').slice('grammar-level-'.length))
    .filter((l) => /^[A-C][12]$/.test(l));
}

// the open lessons of the shown level (a locked "soon" row is disabled)
function pageTopics() {
  return [...document.querySelectorAll('[data-testid^="grammar-topic-"]')]
    .filter((e) => e.getAttribute('aria-disabled') !== 'true')
    .map((e) => e.getAttribute('data-testid').slice('grammar-topic-'.length));
}

// ---------------------------------------------------------------------------------------------
// One Chrome, a list of pairs

const clip = (s) => String(s).replace(/\s+/g, ' ').slice(0, 300);

async function runWorker(pairs, ctx) {
  const chrome = await launchChrome();
  const cdp = connectCdp(chrome.wsUrl);
  const results = [];
  try {
    await cdp.ready;
    const errors = [];
    cdp.on('Runtime.exceptionThrown', (p) => errors.push(clip(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text)));
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') errors.push(clip(p.args.map((a) => a.value ?? a.description ?? a.type).join(' ')));
    });
    cdp.on('Log.entryAdded', (p) => {
      // Cloudflare's own limit on requests from one address (a run is faster than a person): says nothing about the packs
      if (/status of 429/.test(p.entry.text) && /\/api\//.test(p.entry.url ?? '')) return;
      if (p.entry.level === 'error') errors.push(clip(`${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ''}`));
    });
    // the pack requests get the packs about to be deployed; a pack the new deploy does not have answers 404, as it would live
    cdp.on('Fetch.requestPaused', (p) => {
      if (new URL(p.request.url).pathname.startsWith('/api/')) {
        // reading is the real thing; a write (visit counter, crash report) must not reach the live site's statistics
        const reading = p.request.method === 'GET';
        const params = { requestId: p.requestId, ...(reading ? {} : { responseCode: 204 }) };
        cdp.send(reading ? 'Fetch.continueRequest' : 'Fetch.fulfillRequest', params).catch(() => {});
        return;
      }
      const name = /\/content\/([^/?#]+)\.json(?:[?#].*)?$/.exec(p.request.url)?.[1];
      const body = name ? ctx.packs.get(decodeURIComponent(name)) : undefined;
      if (body === undefined) errors.push(`pack missing from the new deploy: ${name ?? p.request.url}`);
      const reply =
        body === undefined
          ? { requestId: p.requestId, responseCode: 404, responseHeaders: [{ name: 'Content-Type', value: 'text/plain' }], body: '' }
          : {
              requestId: p.requestId,
              responseCode: 200,
              responseHeaders: [
                { name: 'Content-Type', value: 'application/json' },
                { name: 'Cache-Control', value: 'no-store' },
              ],
              body,
            };
      cdp.send('Fetch.fulfillRequest', reply).catch(() => {});
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: SPEECH_MUTE });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_LOOKS_SHEET });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_GUEST_SAVE });
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...VIEWPORT, deviceScaleFactor: 1, mobile: true });
    await cdp.send('Fetch.enable', { patterns: ['*/content/*.json', '*/api/*'].map((urlPattern) => ({ urlPattern, requestStage: 'Request' })) });

    const poll = async (expr, timeoutMs) => {
      const end = Date.now() + timeoutMs;
      for (;;) {
        const v = await cdp.evaluate(expr).catch(() => null);
        if (v) return v;
        if (Date.now() > end) return null;
        await sleep(100);
      }
    };
    const page = {
      errors,
      poll,
      settle: () => cdp.evaluate(`(${pageSettle})(300, 6000)`).catch(() => {}),
      find: (spec, timeoutMs) => poll(`(${pageFindTarget})(${JSON.stringify(spec)})`, timeoutMs),
      eval: (expr) => cdp.evaluate(expr),
      click: async (pos) => {
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
          await cdp.send('Input.dispatchMouseEvent', { type, x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
        }
      },
      // a first visit every time: no resume tab, no "returning visitor" welcome screen, no stale-reload mark
      open: async (url) => {
        await cdp.evaluate('try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}').catch(() => {});
        await cdp.send('Page.navigate', { url });
        if (!(await poll(`location.href.startsWith(${JSON.stringify(url)}) && document.readyState === 'complete' && document.body.innerText.trim().length > 0`, 60000))) {
          throw new CheckError(`${url} rendered nothing`);
        }
      },
    };
    for (const pair of pairs) results.push(await runPair(page, pair, ctx));
  } finally {
    cdp.close();
    chrome.stop();
  }
  return results;
}

// Onboarding into the pair, then the course tab. Returns false when the deployed app does not offer the pair.
async function enterCourse(page, pair, ctx) {
  const [src, tgt] = pair.split('-');
  await page.open(`${ctx.url}/`);
  // a deployed bundle may open the how-to video before the onboarding (#177 and on, until the three questions); others
  // go straight to the onboarding, so wait for either, after the pack prefetch of the gate
  await page.poll(`!!document.querySelector('[data-testid="howto-skip"], [data-testid="onboarding-lang-${src}"]')`, 60000);
  const skip = await page.find({ testId: 'howto-skip' }, 0);
  if (skip) {
    await page.click(skip);
    await page.settle();
  }
  // the deployed bundle may be older than the three questions: it has a welcome and an intro step instead of "how much do you know"
  const steps = [`onboarding-lang-${src}`, `onboarding-target-${tgt}`, 'onboarding-know-level', 'onboarding-theme-next', 'level-row-A1'];
  for (let i = 0; i < steps.length; i++) {
    if (steps[i] === 'onboarding-know-level') {
      await page.poll(`!!document.querySelector('[data-testid="onboarding-know-level"], [data-testid="onboarding-start"]')`, 15000);
      if (await page.find({ testId: 'onboarding-start' }, 0)) steps.splice(i, 1, 'onboarding-start', 'onboarding-intro-start');
    }
    const testId = steps[i];
    // the first step waits for the pack prefetch of the gate (components/cloud/CloudGate.tsx)
    const pos = await page.find({ testId }, i === 0 ? 60000 : 15000);
    if (!pos) {
      if (await page.find({ testId: 'cloud-retry' }, 0)) throw new Error('the start stopped at "could not load the lessons"');
      if (testId === `onboarding-target-${tgt}`) return false;
      throw new CheckError(`onboarding step not found: ${testId}`);
    }
    await page.click(pos);
    await page.settle();
  }
  // The thank-you popup of a new version (components/ThanksPopup.tsx, since 4.2.34) covers the screen the first time that
  // version opens, the tab bar too, so the course-tab tap would land on it: close it the way a user does.
  const thanksClose = await page.find({ testId: 'thanks-popup-close' }, 5000);
  if (thanksClose) {
    await page.click(thanksClose);
    await page.settle();
  }
  // Hungarian learners get a one-time tip over the first card (components/learn/LearnTip.tsx, since 4.2.19); its
  // backdrop covers the tab bar, so the course-tab tap would land on it. "No more tips" also stops the later ones.
  const tipOff = await page.find({ testId: 'learn-tip-off' }, 5000);
  if (tipOff) {
    await page.click(tipOff);
    await page.settle();
  }
  const tab = await page.find({ css: ctx.courseTabCss }, 15000);
  if (!tab) {
    const tabs = await page.eval(`[...document.querySelectorAll('[role="tab"]')].map((e) => e.getAttribute('aria-label')).join(' | ')`).catch(() => '');
    throw new CheckError(`no course tab (tabs: ${tabs || 'none'})`);
  }
  await page.click(tab);
  if (!(await page.poll(`!!document.querySelector('[data-testid="grammar-level-buttons"]')`, 15000))) {
    throw new CheckError('the course tab did not open');
  }
  await page.settle();
  return true;
}

async function showLevel(page, level) {
  const pos = await page.find({ testId: `grammar-level-${level}` }, 10000);
  if (!pos) throw new CheckError(`no level button ${level}`);
  await page.click(pos);
  await page.settle();
}

// The list can still move for a moment (seen about a minute after a load): the tap waits until the row stands at the same place twice.
async function findStill(page, spec) {
  let pos = await page.find(spec, 10000);
  for (let i = 0; pos && i < 20; i++) {
    await sleep(100);
    const again = await page.find(spec, 1000);
    if (again && again.x === pos.x && again.y === pos.y) return again;
    pos = again ?? pos;
  }
  return pos;
}

async function runPair(page, pair, ctx) {
  const t0 = Date.now();
  const res = { pair, lessons: 0, secondTaps: [], fails: [], note: null };
  const fail = (where, errs) => res.fails.push({ where, errs: [...new Set(errs)] });
  try {
    let mark = page.errors.length;
    if (!(await enterCourse(page, pair, ctx))) {
      res.note = 'not offered by the deployed app';
      return res;
    }
    if (page.errors.length > mark) fail('start', page.errors.slice(mark));

    const queue = [];
    for (const level of await page.eval(`(${pageLevels})()`)) {
      await showLevel(page, level);
      for (const id of await page.eval(`(${pageTopics})()`)) queue.push({ level, id });
    }
    if (queue.length === 0) throw new CheckError('no open lesson on the course tab');

    let shown = null;
    for (const { level, id } of queue.slice(0, ctx.limit)) {
      if (res.fails.length >= MAX_FAILS_PER_PAIR) {
        res.note = `stopped after ${MAX_FAILS_PER_PAIR} broken lessons`;
        break;
      }
      if (shown !== level || !(await page.find({ testId: `grammar-topic-${id}` }, 0))) {
        await showLevel(page, level);
        shown = level;
      }
      const row = { testId: `grammar-topic-${id}` };
      const pos = await findStill(page, row);
      if (!pos) throw new CheckError(`lesson row not found: ${level}/${id}`);
      mark = page.errors.length;
      await page.click(pos);
      const isOpen = `location.pathname.startsWith('/grammar/')`;
      let opened = await page.poll(isOpen, 10000);
      // A tap that hit the gap beside a moving row leaves the list as it was, without an error. One more tap, as a person would do;
      // a lesson that stays shut then, or an error on the page, counts as broken.
      if (!opened && page.errors.length === mark) {
        const again = await findStill(page, row);
        if (again) {
          res.secondTaps.push(`${level}/${id}`);
          await page.click(again);
        }
        opened = await page.poll(isOpen, 10000);
      }
      await page.settle();
      res.lessons++;
      const errs = page.errors.slice(mark);
      if (!opened) errs.push('the lesson did not open');
      const back = opened && (await page.eval('history.back(), true')) && (await page.poll(`location.pathname === '/course'`, 10000));
      if (errs.length) fail(`${level}/${id}`, errs);
      if (errs.length || !back) {
        // an error boundary replaces the whole stack: start the pair again and go on with the next lesson
        if (!(await enterCourse(page, pair, ctx))) throw new CheckError('the pair disappeared on restart');
        shown = null;
      } else {
        await page.settle();
      }
    }
  } catch (e) {
    if (e instanceof CheckError) res.checkError = e.message;
    else fail('start', [clip(e.message)]);
  } finally {
    res.seconds = Math.round((Date.now() - t0) / 1000);
  }
  return res;
}

// ---------------------------------------------------------------------------------------------
// The result of GitHub

/** The hash of the bundle the site serves now. */
async function liveEntry(url) {
  const html = await fetch(`${url}/`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.text());
  const hash = ENTRY.exec(html)?.[1];
  if (!hash) throw new CheckError(`no bundle in the page of ${url}`);
  return hash;
}

/** The artifact a clean part leaves behind: which live bundle it met. */
export const proofName = (entry, part, parts = GITHUB_PARTS) => `skew-ok-${entry}-${part}of${parts}`;

/** Did every part run clean on this commit, against this live bundle? `artifactsOf(name)` = GitHub's artifacts of that name. */
export async function provenOnGitHub(sha, entry, artifactsOf) {
  for (let part = 1; part <= GITHUB_PARTS; part++) {
    const found = await artifactsOf(proofName(entry, part));
    if (!found.some((a) => a.workflow_run?.head_sha === sha && a.workflow_run.head_branch === 'main')) return false;
  }
  return true;
}

async function artifactsOf(name) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/artifacts?per_page=100&name=${name}`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new CheckError(`GitHub answered ${res.status}`);
  return (await res.json()).artifacts;
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  if (opt.github) {
    const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const proven = await liveEntry(opt.url)
      .then((entry) => provenOnGitHub(sha, entry, artifactsOf))
      .catch((e) => (console.log(`skew-check: GitHub could not be asked (${e.message})`), false));
    if (proven) {
      console.log(`skew-check: clean, GitHub ran it on ${sha.slice(0, 8)} against the bundle that is live now`);
      return;
    }
    console.log('skew-check: no result on GitHub for this commit against the live bundle, so it runs here');
  }
  const worker = opt.local ? await startWorker(opt.local) : null;
  try {
    process.exitCode = await check(worker ? { ...opt, url: worker.url } : opt);
  } finally {
    worker?.stop();
  }
}

async function check(opt) {
  const entry = opt.shard ? await liveEntry(opt.url) : null;
  const all = supportedPairs();
  const pairs = (opt.pairs ?? all).filter((_, i) => !opt.shard || i % opt.shard.of === opt.shard.index - 1);
  for (const p of pairs) if (!all.includes(p)) throw new CheckError(`unknown pair: ${p} (${all.join(', ')})`);
  const packDir = opt.packs ?? buildPacks();
  const courseTabCss = courseTabLabels().map((l) => `[role="tab"][aria-label=${JSON.stringify(l)}]`).join(', ');
  const ctx = { url: opt.url, packs: loadPacks(packDir), limit: opt.limit, courseTabCss };
  console.log(`skew-check: ${opt.url} + ${ctx.packs.size} packs from ${packDir}, ${pairs.length} pairs, ${opt.jobs} Chrome`);

  const groups = Array.from({ length: Math.min(opt.jobs, pairs.length) }, (_, i) => pairs.filter((_, j) => j % opt.jobs === i));
  // allSettled: one Chrome failing to start must not leave the others running when the process exits
  const settled = await Promise.allSettled(groups.map((g) => runWorker(g, ctx)));
  const results = settled.flatMap((s, i) =>
    s.status === 'fulfilled' ? s.value : groups[i].map((pair) => ({ pair, lessons: 0, fails: [], seconds: 0, checkError: s.reason?.message ?? String(s.reason) })),
  );
  if (!opt.packs) fs.rmSync(packDir, { recursive: true, force: true });

  let broken = 0;
  let unchecked = 0;
  for (const r of results.sort((a, b) => pairs.indexOf(a.pair) - pairs.indexOf(b.pair))) {
    const status = r.fails.length ? 'BROKEN' : r.checkError ? 'NOT CHECKED' : 'ok';
    console.log(`${r.pair}: ${status}, ${r.lessons} lessons, ${r.seconds} s${r.note ? `, ${r.note}` : ''}${r.checkError ? `, ${r.checkError}` : ''}`);
    if (r.secondTaps?.length) console.log(`  opened or tried with a second tap: ${r.secondTaps.join(', ')}`);
    for (const f of r.fails) for (const e of f.errs) console.log(`  ${f.where}: ${e}`);
    if (r.fails.length) broken++;
    else if (r.checkError) unchecked++;
  }
  if (broken) {
    console.log(`skew-check: ${broken} pair(s) break on an open old tab, do not deploy as is`);
    return 1;
  }
  if (unchecked) {
    console.log(`skew-check: ${unchecked} pair(s) could not be checked`);
    return 2;
  }
  console.log('skew-check: clean');
  // the proof for --github; not when a deploy came in between, then nobody knows which bundle the pairs met
  if (opt.shard && process.env.GITHUB_OUTPUT && (await liveEntry(opt.url)) === entry) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `proof=${proofName(entry, opt.shard.index, opt.shard.of)}\n`);
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().then(
    () => process.exit(),
    (e) => {
      console.error(`skew-check: ${e instanceof CheckError ? '' : 'unexpected error: '}${e.message}`);
      process.exit(2);
    },
  );
}
