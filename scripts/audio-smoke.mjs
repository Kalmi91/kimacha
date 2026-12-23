// Audio smoke gate on real Android Chrome (npm run smoke:audio).
// Why: mocked speech and crash checks cannot detect a silent listening exercise.
// Pass: every separately recorded speaker tap is audible, and the page itself started that sound.
// Fail: silent without missing-voice feedback, or a reused device's media volume is zero.
// Exit: 0 = complete, 1 = app/volume failure, 2 = rig or cleanup failure, 3 = partial (REPORTED/SKIPPED cases).
// Usage: node scripts/audio-smoke.mjs [--no-build] [--dist <dir>] [--avd <name>] [--reading-only]
// --reading-only records just Dictation, Reading and Sentences (the fixture-heavy part), a diagnostic, not a full pass: a successful run exits 3.
// --learn-only records just both Learn speakers for rig/offline diagnostics; a successful partial run exits 3.
// SCRCPY selects the executable, otherwise scrcpy must be on PATH; ANDROID_HOME selects the SDK.
// Starts a local export server, a read-only headless AVD with a WAV-only host audio backend, one Chrome tab,
// adb forward/reverse and per-window scrcpy WAV recorders with host audio playback disabled.
// Undoes each started process, tab, site data, forward, reverse and temporary device setting on every exit.
// Existing AVDs need a verified -audio wav launch flag and no other Chrome debugging forward.
// -no-audio was tried first: on this image the media stream stayed at zero even after --set 10.
// The table says per case whether the sound came from a recorded voice file or from the browser speech engine.
// Keeps WAVs and logs in the OS temp folder kimacha-audio-smoke; never addresses a real phone.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { findNotificationPromoDecline } from './chrome-promo.mjs';
import measurement from './audio-measure.cjs';
const { measureWav, caseResult, resultCode } = measurement;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WINDOWS = process.platform === 'win32';
const SDK = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const ADB = path.join(SDK, 'platform-tools', WINDOWS ? 'adb.exe' : 'adb');
const EMULATOR = path.join(SDK, 'emulator', WINDOWS ? 'emulator.exe' : 'emulator');
const OUT = path.join(os.tmpdir(), 'kimacha-audio-smoke', new Date().toISOString().replace(/[:.]/g, '-'));

function readNoVoiceMessages() {
  return ['en', 'es', 'hu', 'de'].map((locale) => {
    const source = fs.readFileSync(path.join(ROOT, 'lib', 'i18n', locale, 'common.ts'), 'utf8');
    const text = /^\s+noVoice:\s*'([^'\\]*)',?\s*$/m.exec(source)?.[1];
    if (!text) throw new CannotRun(`Cannot read audio.noVoice for ${locale}`);
    return text;
  });
}

const CHROME = 'com.android.chrome';
const CHROME_MAIN = `${CHROME}/com.google.android.apps.chrome.Main`;
const CHROME_FLAGS_FILE = '/data/local/tmp/chrome-command-line';
const PLAY = 'com.android.vending';
const ERROR_DIALOGS_SETTING = 'hide_error_dialogs';
const BLANK = '/__smoke-blank';

const FIND_MS = 45000; // a screen must show its control within this (a page load parses the whole bundle)
const BOOT_MS = 5 * 60000;
const CALM_FIRST_MS = 60000; // after a boot, wait this long
const CALM_MS = 6 * 60000; // and then at most this long for the 1-minute load average to fall below CALM_LOAD
const CALM_LOAD = 5;
const BUILD_MS = 15 * 60000;
const RUN_MS = 75 * 60000; // includes the guest's real vocabulary and grammar preparation on a slow AVD

// Real speech is untouched. Host silence uses the emulator's WAV renderer and scrcpy --no-audio-playback.
// These page helpers locate controls and verify that an adb tap reached them.
const PAGE_SCRIPT = `(() => {
  if (window.__audio) return;
  const k = (window.__audio = { el: null });
  const desc = (el) => {
    if (!el || !el.tagName) return String(el === document ? 'document' : el);
    const id = el.getAttribute('data-testid');
    return el.tagName + (id ? '#' + id : '');
  };
  document.addEventListener('pointerdown', (e) => {
    k.lastTarget = e.target;
    k.lastAt = Math.round(e.clientX) + ',' + Math.round(e.clientY);
  }, true);
  // Did the last tap land on what find() chose? A screen that re-rendered between the two has a new element for the same
  // control, which then is the one to watch.
  k.landed = (spec) => {
    const t = k.lastTarget;
    if (!t) return null;
    if (k.el && (t === k.el || k.el.contains(t))) return 'yes';
    const same = spec.sel && t.closest(spec.sel);
    if (same) {
      k.el = same;
      return 'yes';
    }
    const r = k.el ? k.el.getBoundingClientRect() : {};
    const tr = t.getBoundingClientRect();
    return 'on ' + desc(t) + ' at ' + k.lastAt + ' (it is ' + Math.round(tr.top) + '+' + Math.round(tr.height) + ', the aimed one ' + Math.round(r.top) + '+' + Math.round(r.height) + ')';
  };
  // A point on the element that a tap really reaches: the element may be covered in part (the feedback button sits on the
  // right end of some fields), or kept in the DOM behind the current screen.
  const pointOn = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden') return null;
    for (const fx of [0.5, 0.25, 0.1]) {
      const x = r.left + r.width * fx;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      // A button's testID can sit on a box inside the part that takes the touch. A field takes it itself: if its parent
      // gets the touch, the field does not take touches yet (a screen coming in).
      const isField = /^(INPUT|TEXTAREA)$/.test(el.tagName);
      if (hit && (hit === el || el.contains(hit) || (!isField && hit.contains(el)))) return { x, y };
    }
    return null;
  };
  k.find = (spec) => {
    let list = spec.sel ? [...document.querySelectorAll(spec.sel)] : [];
    if (!list.length && spec.text) {
      // innerText follows the CSS upper-casing of the themes
      const same = (e) => (e.innerText || '').trim().toLowerCase() === spec.text.toLowerCase();
      list = [...document.querySelectorAll('*')].filter((e) => same(e) && ![...e.children].some(same));
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const p = pointOn(list[i]);
      if (p) {
        k.el = list[i];
        return p;
      }
    }
    return null;
  };
  // Observation only: who makes the sound. The app plays recorded voices through an Audio element (blob: source) and falls
  // back to speechSynthesis; both calls pass straight through to the original.
  k.sound = { media: new Set(), recorded: 0, engine: 0 };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (this.src && !/^data:/.test(this.src)) { k.sound.media.add(this); k.sound.recorded++; }
    return play.apply(this, arguments);
  };
  if (window.speechSynthesis) {
    const speak = speechSynthesis.speak;
    speechSynthesis.speak = function () { k.sound.engine++; return speak.apply(this, arguments); };
  }
  k.sound.reset = () => { k.sound.recorded = 0; k.sound.engine = 0; };
  k.sound.busy = () => !!(window.speechSynthesis && (speechSynthesis.speaking || speechSynthesis.pending)) || [...k.sound.media].some((m) => !m.paused && !m.ended);
  k.sound.state = () => 'engine speaking=' + !!(window.speechSynthesis && speechSynthesis.speaking) + ' pending=' + !!(window.speechSynthesis && speechSynthesis.pending) + ', recorded clip playing=' + [...k.sound.media].some((m) => !m.paused && !m.ended);
  k.sound.source = () => (k.sound.recorded && k.sound.engine ? 'recorded+engine' : k.sound.recorded ? 'recorded' : k.sound.engine ? 'engine' : 'none');
  // The next tap only measures where the page starts on the screen: the app does not see it.
  k.measureNextTap = () => {
    const types = ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click'];
    k.measured = null;
    const stop = (e) => {
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
      if (e.type === 'pointerdown') k.measured = { x: e.clientX, y: e.clientY };
    };
    types.forEach((t) => window.addEventListener(t, stop, { capture: true, passive: false }));
    k.measureDone = () => types.forEach((t) => window.removeEventListener(t, stop, { capture: true }));
    return devicePixelRatio;
  };
})();`;

const testId = (id, text) => ({ sel: `[data-testid="${id}"]`, text });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shortError = (e) => String(e?.message ?? e).split('\n')[0].slice(0, 200);

// The check itself could not run (exit 2): no device, a control that never showed up, a tap that landed elsewhere.
class CannotRun extends Error {}

// Polls until fn gives something truthy. An error counts as "not yet": a page that is just navigating cannot be asked.
async function until(fn, ms, step = 250) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {
      // not yet
    }
    if (Date.now() >= end) return null;
    await sleep(step);
  }
}

// ---------------------------------------------------------------------------------------------
// Clean-up: every step registers its undo as soon as it has acted, and they run last-in first-out.

const cleanups = [];

function addCleanup(label, fn) {
  const entry = { label, fn };
  cleanups.push(entry);
  return () => cleanups.splice(cleanups.indexOf(entry), 1);
}

async function cleanUp() {
  let clean = true;
  while (cleanups.length) {
    const { label, fn } = cleanups.pop();
    try {
      await fn();
    } catch (e) {
      clean = false;
      console.log(`CLEAN-UP FAILED, ${label}: ${shortError(e)}`);
    }
  }
  return clean;
}

let finishing = false;
async function finish(code, message) {
  if (finishing) return;
  finishing = true;
  if (message) console.log(message);
  const clean = await cleanUp();
  if (runRows.length) printResults();
  process.exit(!clean ? 2 : code);
}

function killTree(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (WINDOWS) {
    execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], () => {});
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      child.kill('SIGKILL');
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The web export and its static server

// The same two commands as `build:web` in cloud/package.json. A time limit, and the tree killed with it: with shell: true a
// plain kill would only reach the shell.
function buildEnv() {
  const env = { ...process.env, CI: '1' };
  delete env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
  return env;
}

function runBuildStep(command) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(OUT, { recursive: true });
    const logFile = path.join(OUT, 'build.log');
    const log = fs.openSync(logFile, 'a');
    const child = spawn(command, { cwd: ROOT, shell: true, detached: !WINDOWS, stdio: ['ignore', log, log], env: buildEnv() });
    const undo = addCleanup(`stop ${command}`, async () => killTree(child));
    const timer = setTimeout(() => {
      killTree(child);
      reject(new CannotRun(`"${command}" did not finish in ${BUILD_MS / 60000} min, see ${logFile}`));
    }, BUILD_MS);
    child.on('error', (e) => reject(new CannotRun(`"${command}": ${shortError(e)}`)));
    child.on('exit', (code) => {
      clearTimeout(timer);
      undo();
      fs.closeSync(log);
      if (code === 0) resolve();
      else reject(new CannotRun(`"${command}" failed (exit ${code}), see ${logFile}`));
    });
  });
}

// Into an empty folder of its own (the Metro cache keeps old files when dist/ is reused), with the recorded web voices copied
// in like `build:web`. No EXPO_PUBLIC_KIMACHA_TALK_KEY: the build must not carry a key.
async function buildExport(dist) {
  console.log(`Building the web export (${dist})...`);
  fs.rmSync(dist, { recursive: true, force: true });
  await runBuildStep(`npx expo export -p web --clear --output-dir "${dist}"`);
  await runBuildStep(`node scripts/build-web-content.mjs "${dist}"`);
  await runBuildStep(`node scripts/web-audio-copy.mjs copy "${dist}"`);
}

const CONTENT_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.idx': 'application/octet-stream' };

// Like production (cloud/wrangler.toml, single-page-application): <route>.html, then the SPA entry for a route; a missing file is 404.
function serve(dist) {
  const server = http.createServer((req, res) => {
    const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (route === BLANK) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>audio smoke</title>');
      return;
    }
    if (route.startsWith('/api/')) {
      res.writeHead(503);
      res.end();
      return;
    }
    const candidates = path.extname(route) ? [route] : [route, `${route}.html`, path.join(route, 'index.html'), '/index.html'];
    for (const candidate of candidates) {
      const file = path.join(dist, candidate);
      if (file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        const ext = path.extname(file);
        const size = fs.statSync(file).size;
        const headers = { 'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-store' : 'max-age=3600', 'Accept-Ranges': 'bytes' };
        // Recorded voices are audio packs: serve byte ranges like the real site, in case the player asks for one.
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        const start = range ? (range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1])) : 0;
        const end = range && range[1] !== '' && range[2] !== '' ? Math.min(Number(range[2]), size - 1) : size - 1;
        if (range && start <= end && start < size) {
          res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
          fs.createReadStream(file, { start, end }).pipe(res);
          return;
        }
        res.writeHead(200, { ...headers, 'Content-Length': size });
        fs.createReadStream(file).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      addCleanup('stop the static server', () => new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }));
      resolve(server.address().port);
    });
  });
}

// ---------------------------------------------------------------------------------------------
// adb and the emulator

const execFileAsync = promisify(execFile);

async function adb(args, { timeout = 30000, binary = false } = {}) {
  const { stdout } = await execFileAsync(ADB, args, { timeout, maxBuffer: 64 << 20, encoding: binary ? 'buffer' : 'utf8', windowsHide: true });
  return stdout;
}

function deviceOf(serial) {
  return {
    serial,
    adb: (args, opts) => adb(['-s', serial, ...args], opts),
    shell: async (command, opts) => (await adb(['-s', serial, 'shell', command], opts)).trim(),
  };
}

async function runningEmulators() {
  return (await adb(['devices']))
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(([serial, state]) => /^emulator-\d+$/.test(serial) && state === 'device')
    .map(([serial]) => serial);
}

async function startEmulator(avd, taken) {
  let port = 5560;
  while (taken.includes(`emulator-${port}`)) port += 2;
  const serial = `emulator-${port}`;
  console.log(`Starting ${avd} on ${serial}...`);
  const child = spawn(EMULATOR, ['-avd', avd, '-read-only', '-port', String(port), '-no-snapshot-save', '-audio', 'wav', '-no-window', '-no-boot-anim'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: !WINDOWS, windowsHide: true,
    env: { ...process.env, QEMU_AUDIO_DRV: 'wav', QEMU_WAV_PATH: path.join(OUT, 'emulator-host-sink.wav') },
  });
  let tail = '';
  const keep = (data) => {
    tail = (tail + data).slice(-600);
  };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  let spawnError = null;
  child.on('error', (e) => {
    spawnError = e;
  });
  addCleanup(`stop the emulator ${serial}`, async () => {
    await adb(['-s', serial, 'emu', 'kill'], { timeout: 15000 }).catch(() => {});
    await until(() => child.exitCode !== null || child.signalCode !== null, 30000, 500);
    killTree(child);
  });
  const end = Date.now() + BOOT_MS;
  while (Date.now() < end) {
    if (spawnError) throw new CannotRun(`the emulator did not start: ${shortError(spawnError)}`);
    if (child.exitCode !== null) throw new CannotRun(`the emulator exited while booting: ${tail.trim().split('\n').pop()}`);
    const booted = await adb(['-s', serial, 'shell', 'getprop sys.boot_completed'], { timeout: 10000 }).catch(() => '');
    if (booted.trim() === '1') {
      // Keep network access for real TTS voices. Wait for the boot load before driving Chrome.
      // The load average starts low after a snapshot, so it only counts after a first wait.
      const device = deviceOf(serial);
      console.log('Waiting for the fresh boot to calm down...');
      await device.shell('svc wifi enable; svc data enable');
      await sleep(CALM_FIRST_MS);
      const calm = await until(async () => Number((await device.shell('cat /proc/loadavg')).split(' ')[0]) < CALM_LOAD, CALM_MS, 3000);
      if (!calm) console.log(`The emulator's load stayed above ${CALM_LOAD} for ${CALM_MS / 60000} min, going on anyway.`);
      return { device, started: true };
    }
    await sleep(3000);
  }
  throw new CannotRun(`${avd} did not boot in ${BOOT_MS / 60000} min`);
}

// The chosen AVD by name. A phone on USB has a serial of its own and never matches.
async function acquireEmulator(avd) {
  const serials = await runningEmulators();
  for (const serial of serials) {
    const name = await adb(['-s', serial, 'emu', 'avd', 'name'], { timeout: 10000 }).catch(() => '');
    if (name.split(/\r?\n/)[0].trim() !== avd) continue;
    const forwards = await adb(['forward', '--list']);
    const busy = forwards.split(/\r?\n/).find((line) => line.startsWith(`${serial} `) && line.includes('chrome_devtools_remote'));
    if (busy) {
      const local = busy.split(/\s+/)[1];
      throw new CannotRun(`${avd} (${serial}) has a Chrome debugging forward (${local}): something else is driving it. Wait for it, use --avd, or if it is stale: adb -s ${serial} forward --remove ${local}`);
    }
    // Reusing an emulator must not risk host playback. Require proof of its launch flags.
    const processes = WINDOWS
      ? (await execFileAsync('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'emulator.exe' } | Select-Object -ExpandProperty CommandLine"], { windowsHide: true })).stdout
      : (await execFileAsync('ps', ['-eo', 'args'])).stdout;
    if (!processes.split(/\r?\n/).some((line) => line.includes(avd) && /-audio\s+wav\b/.test(line) && line.includes(`-port ${serial.slice(9)}`))) throw new CannotRun('the running AVD has no verified -audio wav launch flag and matching port; use a stopped AVD or a different --avd');
    return { device: deviceOf(serial), started: false };
  }
  return startEmulator(avd, serials);
}

// ---------------------------------------------------------------------------------------------
// Chrome

const getJson = async (url) => (await fetch(url, { signal: AbortSignal.timeout(5000) })).json();

// Chrome on a fresh AVD opens with its first-run screen, and no page target exists behind it.
async function skipChromeFirstRun(device) {
  const debugApp = await device.shell('settings get global debug_app');
  const flagsBefore = await device.shell(`cat ${CHROME_FLAGS_FILE}`).catch(() => null);
  addCleanup('restore the Chrome flags', async () => {
    await device.shell(`am force-stop ${CHROME}`);
    await device.shell(debugApp === 'null' ? 'am clear-debug-app' : `am set-debug-app --persistent ${debugApp}`);
    await device.shell(flagsBefore === null ? `rm -f ${CHROME_FLAGS_FILE}` : `echo '${flagsBefore}' > ${CHROME_FLAGS_FILE}`);
  });
  await device.shell(`am force-stop ${CHROME}; am set-debug-app --persistent ${CHROME}; echo '_ --disable-fre --no-default-browser-check --no-first-run' > ${CHROME_FLAGS_FILE}`);
}

// After the first run Chrome shows a modal notification promo that covers the page; tap "No thanks" if it is there.
async function dismissNotificationPromo(device) {
  for (let i = 0; i < 3; i++) {
    await device.shell('uiautomator dump /data/local/tmp/kimacha-audio-ui.xml >/dev/null 2>&1').catch(() => {});
    const xml = await device.shell('cat /data/local/tmp/kimacha-audio-ui.xml').catch(() => '');
    const point = findNotificationPromoDecline(xml);
    if (point) {
      await device.shell(`input tap ${point.x} ${point.y}`);
      await sleep(1000);
      return true;
    }
    await sleep(1500);
  }
  return false;
}

// The one-time "Four new looks" sheet (components/LooksSheet.tsx, since 4.3.0) covers a returning user's first screen:
// set its once flag before the app loads. An older build does not know the flag.
const NO_LOOKS_SHEET = "try{localStorage.setItem('kimacha.looksSheetSeen','1')}catch(e){}";

function connectCdp(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let lastId = 0;
    const waiting = new Map();
    const failAll = (reason) => {
      for (const { reject: rejectOne } of waiting.values()) rejectOne(new Error(reason));
      waiting.clear();
    };
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      const entry = data.id && waiting.get(data.id);
      if (!entry) return;
      waiting.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) entry.reject(new Error(data.error.message));
      else entry.resolve(data.result);
    };
    ws.onerror = () => reject(new Error('the CDP WebSocket failed'));
    ws.onclose = () => failAll('the CDP WebSocket closed');
    ws.onopen = () =>
      resolve({
        send: (method, params = {}) =>
          new Promise((resolveOne, rejectOne) => {
            const id = ++lastId;
            const timer = setTimeout(() => {
              waiting.delete(id);
              rejectOne(new Error(`CDP ${method} timed out`));
            }, 20000);
            waiting.set(id, { resolve: resolveOne, reject: rejectOne, timer });
            ws.send(JSON.stringify({ id, method, params }));
          }),
        close: () => ws.close(),
      });
  });
}

// Opens the blank page, not the app, and attaches: the page script has to be in place before the app loads.
async function openTab(device, devtoolsPort, base) {
  const ourTab = async () => (await getJson(`http://127.0.0.1:${devtoolsPort}/json`)).find((t) => t.type === 'page' && t.url.startsWith(base));
  const launch = () => device.shell(`am start -n ${CHROME_MAIN} -a android.intent.action.VIEW -d ${base}${BLANK}`);
  await launch();
  let tab = await until(ourTab, 15000, 500);
  if (!tab) {
    await skipChromeFirstRun(device);
    await launch();
    tab = await until(ourTab, 45000, 500);
  }
  if (!tab) {
    const top = await device.shell('dumpsys activity activities | grep -m1 topResumedActivity').catch(() => '?');
    throw new CannotRun(`Chrome did not open the page. Top activity: ${top.slice(0, 120)}`);
  }
  addCleanup('close the Chrome tab', async () => {
    await fetch(`http://127.0.0.1:${devtoolsPort}/json/close/${tab.id}`, { signal: AbortSignal.timeout(5000) });
  });
  const cdp = await connectCdp(tab.webSocketDebuggerUrl);
  addCleanup('close the CDP connection', async () => cdp.close());
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const clearSiteData = () => cdp.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
  await clearSiteData();
  addCleanup('clear the site data', clearSiteData);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_SCRIPT });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_LOOKS_SHEET });
  return cdp;
}

// ---------------------------------------------------------------------------------------------
// One run: real taps, what the page and the input method say about them

class Session {
  constructor(device, cdp, base) {
    this.device = device;
    this.cdp = cdp;
    this.base = base;
    this.results = [];
    this.offset = null;
    this.size = null;
  }

  async readScreenSize() {
    const size = [...(await this.device.shell('wm size')).matchAll(/(\d+)x(\d+)/g)].pop();
    const density = [...(await this.device.shell('wm density')).matchAll(/density: (\d+)/g)].pop();
    this.size = { width: Number(size[1]), height: Number(size[2]), density: Number(density[1]) };
  }

  async ev(expression) {
    const r = await this.cdp.send('Runtime.evaluate', { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  // Where the page starts on the screen (status bar + Chrome's toolbar): measured with one tap the app does not see.
  async measure(retry = true) {
    const dpr = await this.ev('window.__audio.measureNextTap()');
    const x = Math.round(this.size.width / 2);
    const y = Math.round(this.size.height / 3);
    await this.device.shell(`input tap ${x} ${y}`);
    const at = await until(() => this.ev('window.__audio.measured'), 4000);
    await sleep(400); // the rest of the tap's events
    await this.ev('window.__audio.measureDone()');
    // The promo can show up after the page is open, in front of it.
    if (!at && retry && await dismissNotificationPromo(this.device)) return this.measure(false);
    if (!at) {
      // What is on top is only visible on the device's own screen, not in the page.
      const shot = path.join(OUT, 'device-screen.png');
      try {
        await this.device.shell('screencap -p /data/local/tmp/kimacha-audio-screen.png');
        await this.device.adb(['pull', '/data/local/tmp/kimacha-audio-screen.png', shot]);
        console.log(`Device screen: ${shot}`);
      } catch {
        // the report below is enough
      }
    }
    if (!at) throw new CannotRun('a tap on the middle of the screen did not reach the page (something of Chrome or Android is on top?)');
    this.offset = { dpr, x: x - at.x * dpr, y: y - at.y * dpr };
  }

  // The point of a control that has stopped moving: a tap on a screen still sliding in would land elsewhere.
  async find(spec, ms = FIND_MS) {
    let previous = null;
    return until(async () => {
      for (const id of ['cloud-ask-no', 'cloud-declined-ok', 'learn-tip-off']) {
        const noticeSpec = testId(id);
        if (spec.sel === noticeSpec.sel) continue;
        const notice = await this.ev(`window.__audio.find(${JSON.stringify(noticeSpec)})`);
        if (notice) {
          await this.measure();
          const currentNotice = await this.ev(`window.__audio.find(${JSON.stringify(noticeSpec)})`);
          if (!currentNotice) continue;
          await this.tapPoint(noticeSpec, currentNotice, `dismiss ${id}`);
          console.log(`${id} dismissed through the UI.`);
          await sleep(300);
        }
      }
      const point = await this.ev(`window.__audio.find(${JSON.stringify(spec)})`);
      const still = point && previous && Math.abs(point.x - previous.x) < 1 && Math.abs(point.y - previous.y) < 1;
      previous = point;
      return still ? point : null;
    }, ms, 300);
  }

  // A tap at a point of the page; it must land on the element find() chose, or nothing after it proves anything.
  async tapPoint(spec, point, what) {
    const { dpr, x, y } = this.offset;
    await this.ev('window.__audio.lastTarget = null');
    await this.device.shell(`input tap ${Math.round(point.x * dpr + x)} ${Math.round(point.y * dpr + y)}`);
    const landed = await until(() => this.ev(`window.__audio.landed(${JSON.stringify(spec)})`), 4000);
    if (!landed) throw new CannotRun(`the tap on ${what} did not reach the page (point=${Math.round(point.x)},${Math.round(point.y)}, dpr=${dpr}, offset=${Math.round(x)},${Math.round(y)})`);
    if (landed !== 'yes') throw new CannotRun(`the tap on ${what} at y=${Math.round(point.y)} landed ${landed}`);
  }

  async tap(spec, what) {
    if (spec.sel) await this.ev(`document.querySelector(${JSON.stringify(spec.sel)})?.scrollIntoView({block:'center', inline:'center'})`);
    await this.measure();
    const point = await this.find(spec);
    if (!point) throw new CannotRun(`${what} did not show up in ${FIND_MS / 1000} s`);
    await this.tapPoint(spec, point, what);
  }

  // Page load. A returning visitor without a sign-in lands on the welcome screen first (components/cloud/CloudGate.tsx).
  async open(route, expected) {
    const welcome = testId('cloud-welcome');
    const howto = testId('howto-skip');
    await this.cdp.send('Page.navigate', { url: this.base + route });
    const where = () => this.ev(`window.__audio.find(${JSON.stringify(howto)}) ? 'howto' : window.__audio.find(${JSON.stringify(welcome)}) ? 'welcome' : window.__audio.find(${JSON.stringify(expected)}) ? 'there' : null`);
    let arrived = await until(where, FIND_MS);
    if (!arrived) {
      const page = await this.ev('location.href + ": " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 200)').catch(() => '(page unavailable)');
      const shot = await this.cdp.send('Page.captureScreenshot').catch(() => null);
      if (shot) fs.writeFileSync(path.join(OUT, 'open-failure.png'), Buffer.from(shot.data, 'base64'));
      throw new CannotRun(`${route} did not show up in ${FIND_MS / 1000} s; page: ${page}`);
    }
    await this.measure();
    if (arrived === 'howto') {
      await this.tap(howto, 'Skip on the how-to screen');
      arrived = await until(where, FIND_MS);
    }
    if (arrived === 'welcome' && expected.sel !== welcome.sel) await this.tap(testId('cloud-welcome-third'), 'Skip on the welcome screen');
  }

}

// ---------------------------------------------------------------------------------------------
// Audio capture. scrcpy's time limit finalizes the RIFF header, including on Windows.

const runRows = [];
let recordingNumber = 0;
let scrcpy;

async function checkScrcpy() {
  scrcpy = process.env.SCRCPY || 'scrcpy';
  let help;
  try {
    help = (await execFileAsync(scrcpy, ['--help'], { windowsHide: true, timeout: 15000 })).stdout;
  } catch {
    throw new CannotRun('Install scrcpy with raw WAV audio recording support and set SCRCPY to its executable, or add scrcpy to PATH.');
  }
  for (const option of ['--audio-codec', '--no-video', '--no-window', '--no-control', '--no-audio-playback', '--require-audio', '--record', '--time-limit']) {
    if (!help.includes(option)) throw new CannotRun(`scrcpy does not support ${option}; install a current scrcpy and set SCRCPY or PATH.`);
  }
  if (!/\bwav\b/.test(help) || !/\braw\b/.test(help)) throw new CannotRun('Install scrcpy with raw WAV recording support.');
}

async function record(s, name, seconds, press, calibrating = false) {
  const stem = `${String(++recordingNumber).padStart(3, '0')}-${name.replace(/[^a-z0-9-]/gi, '-')}`;
  const file = path.join(OUT, `${stem}.wav`);
  // The time limit includes server startup and route-volume setup; verify actual WAV duration below.
  const args = ['--serial', s.device.serial, '--audio-codec=raw', '--audio-source=output', '--no-video', '--no-window', '--no-control', '--no-audio-playback', '--require-audio', `--time-limit=${seconds + 8}`, `--record=${file}`];
  const child = spawn(scrcpy, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const keep = (data) => { log += data.toString(); };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  let ended = false;
  let error;
  const done = new Promise((resolve) => {
    child.on('error', (e) => { error = e; ended = true; resolve(); });
    child.on('exit', () => { ended = true; resolve(); });
  });
  const stop = async () => {
    if (!ended) {
      killTree(child);
      if (!(await until(() => ended, 10000))) throw new CannotRun('scrcpy did not stop');
    }
  };
  const undo = addCleanup(`stop scrcpy ${stem}`, stop);
  try {
    const ready = await until(() => /Recording started/i.test(log) || ended, 20000, 100);
    if (!ready || ended) throw new CannotRun(`scrcpy did not start recording: ${shortError(error || log.slice(-500))}`);
    if (!(await until(() => fs.existsSync(file) && fs.statSync(file).size > 4096, 10000, 100))) throw new CannotRun('scrcpy produced no audio frames');
    const volume = await s.device.shell('cmd media_session volume --stream 3 --get');
    const captureVolume = Number(/volume is (\d+)/i.exec(volume)?.[1]);
    if (!Number.isFinite(captureVolume)) throw new CannotRun('Cannot read recording-route media volume');
    if (!calibrating && captureVolume !== s.volume) throw new CannotRun(`Recording-route volume ${captureVolume} differs from device volume ${s.volume}`);
    if (press) await press();
    const finished = await until(() => ended, (seconds + 20) * 1000, 200);
    if (!finished) throw new CannotRun(`scrcpy recording timed out: ${file}`);
    await done;
    fs.writeFileSync(path.join(OUT, `${stem}.log`), log);
    if (error || child.exitCode !== 0) throw new CannotRun(`scrcpy failed: ${shortError(error || log.slice(-500))}`);
    const measured = measureWav(fs.readFileSync(file));
    // Check actual samples separately from the recorder's wall-time limit, which includes startup.
    // The page's speaking/pending check below rejects speech outlasting the recording.
    if (measured.durationMs < 1000) throw new CannotRun(`Recording was too short (${measured.durationMs} ms): ${file}`);
    return { ...measured, wav: file };
  } catch (e) {
    fs.writeFileSync(path.join(OUT, `${stem}.log`), log);
    const shot = s.cdp ? await s.cdp.send('Page.captureScreenshot').catch(() => null) : null;
    if (shot) {
      const screenshot = path.join(OUT, `${stem}-failure.png`);
      fs.writeFileSync(screenshot, Buffer.from(shot.data, 'base64'));
      console.log(`Recording failure screenshot: ${screenshot}`);
    }
    throw e instanceof CannotRun ? e : new CannotRun(`Invalid recording ${file}: ${shortError(e)}`);
  } finally {
    await stop();
    undo();
  }
}

async function setCaptureVolume(s, value) {
  // On this image cmd media_session --set logs a request without changing the index. The system slider works.
  // A loaded emulator shows the screen late: ask for it and dump again until the Media volume row is in the dump.
  const xml = await until(async () => {
    await s.device.shell('am start -a android.settings.SOUND_SETTINGS');
    await sleep(3000);
    await s.device.shell('rm -f /data/local/tmp/kimacha-audio-settings.xml');
    await s.device.shell('uiautomator dump /data/local/tmp/kimacha-audio-settings.xml', { timeout: 30000 });
    const dump = await s.device.shell('cat /data/local/tmp/kimacha-audio-settings.xml');
    return dump.includes('text="Media volume"') ? dump : null;
  }, 240000, 2000);
  if (!xml) throw new CannotRun('Android Sound settings did not show the Media volume row');
  const mediaAt = xml.indexOf('text="Media volume"');
  if (mediaAt < 0) throw new CannotRun('Android Sound settings did not show the Media volume row');
  const bounds = /class="android.widget.SeekBar"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(xml.slice(mediaAt));
  if (!bounds) throw new CannotRun('Android Sound settings did not expose the media volume slider');
  const [, left, top, right, bottom] = bounds.map(Number);
  const padding = (bottom - top) / 4;
  const x = left + padding + (right - left - 2 * padding) * value / s.maxVolume;
  await s.device.shell(`input tap ${Math.round(x)} ${Math.round((top + bottom) / 2)}`);
  const actual = await s.device.shell('cmd media_session volume --stream 3 --get');
  if (Number(/volume is (\d+)/i.exec(actual)?.[1]) !== value) throw new CannotRun(`Android media slider did not set capture volume ${value}: ${actual}`);
}

async function calibrateCaptureRoute(s) {
  let before;
  await record(s, 'capture-route-setup', 10, async () => {
    before = Number(/volume is (\d+)/i.exec(await s.device.shell('cmd media_session volume --stream 3 --get'))?.[1]);
    if (!Number.isFinite(before)) throw new CannotRun('Cannot read capture volume before calibration');
    if (before !== s.volume) {
      addCleanup('restore capture-route volume', () => record(s, 'capture-route-restore', 10, () => setCaptureVolume(s, before), true));
      await setCaptureVolume(s, s.volume);
    }
  }, true);
  console.log(`Capture-route volume: ${before} -> ${s.volume}, matching device volume; restored during cleanup.`);
}

async function installFeedbackObserver(s) {
  await s.ev(`(() => {
    window.__audio.feedback = [];
    const collect = () => {
      for (const el of document.querySelectorAll('[data-testid="speech-feedback"]')) {
        if (el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') {
          const text = (el.innerText || el.textContent || '').trim();
          if (text && !window.__audio.feedback.includes(text)) window.__audio.feedback.push(text);
        }
      }
    };
    new MutationObserver(collect).observe(document.documentElement, {subtree:true, childList:true, characterData:true, attributes:true});
    collect();
  })()`);
}

// A typing card (the Sentences listening step) keeps the soft keyboard up after the blur: it shrinks the page so that the
// speaker sits under the header. Hide it with the system Back key, which only closes an open keyboard.
async function hideKeyboard(s) {
  const imeShown = async () => /mInputShown=true/.test(await s.device.shell('dumpsys input_method | grep -m1 mInputShown'));
  if (await imeShown()) {
    await s.device.shell('input keyevent KEYCODE_BACK');
    await until(async () => !(await imeShown()), 10000);
    await sleep(700);
  }
}

async function audioCase(s, pair, name, spec, seconds = 18) {
  await s.ev('document.activeElement?.blur()');
  await sleep(700); // let the typing card finish its keyboard-driven scroll before locating its speaker
  await hideKeyboard(s);
  if (spec.sel) await s.ev(`document.querySelector(${JSON.stringify(spec.sel)})?.scrollIntoView({block:'center', inline:'center'})`);
  const point = await s.find(spec, 10000);
  if (!point) {
    const text = await s.ev('document.body.innerText.replace(/\\s+/g, " ").slice(0, 240)');
    const where = spec.sel ? await s.ev(`(() => { const e = document.querySelector(${JSON.stringify(spec.sel)}); if (!e) return 'not in the page'; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' (viewport ' + innerWidth + 'x' + innerHeight + '), on top there: ' + (h ? h.tagName + '#' + (h.getAttribute('data-testid') || '') : 'nothing'); })()`) : '';
    const shot = await s.cdp.send('Page.captureScreenshot').catch(() => null);
    if (shot) fs.writeFileSync(path.join(OUT, `${pair}-${name.replace(/[^a-z0-9-]/gi, '-')}-notreachable.png`), Buffer.from(shot.data, 'base64'));
    runRows.push({ pair, case: name, result: 'SKIPPED', reason: `Control not reachable: ${spec.sel || spec.text}; ${where}; page: ${text}` });
    return;
  }
  await s.measure();
  // Give automatic speech on entering a screen time to finish; never cancel or mock it.
  const idle = await until(() => s.ev('!window.__audio.sound.busy()'), s.learnOnly ? 2000 : 90000, 500);
  // A pending flag is not evidence of sound. The recorded baseline decides whether the press can be isolated.
  if (!idle) console.log(`${pair} ${name}: speech still pending, checking the actual quiet baseline.`);
  await sleep(1000);
  const quiet = await record(s, `${pair}-${name}-quiet`, 4);
  if (quiet.peak > 0.05) throw new CannotRun(`${pair} ${name}: quiet baseline is contaminated (peak ${quiet.peak}, voiced ${quiet.voicedMs} ms), ${quiet.wav}`);
  // Only feedback observed after this press counts. A stale message cannot excuse a silent tap.
  await s.ev('window.__audio.feedback = []; window.__audio.sound.reset()');
  const measured = await record(s, `${pair}-${name}-press`, seconds, async () => {
    await s.ev('document.activeElement?.blur()');
    await hideKeyboard(s);
    if (spec.sel) await s.ev(`document.querySelector(${JSON.stringify(spec.sel)})?.scrollIntoView({block:'center', inline:'center'})`);
    await s.measure();
    const current = await s.find(spec, 4000);
    if (!current) throw new CannotRun(`${name}: control moved away before recording`);
    await s.tapPoint(spec, current, name);
  });
  const messages = await s.ev('window.__audio.feedback');
  const feedback = messages.join(' / ');
  const pending = await s.ev('window.__audio.sound.busy()');
  const source = await s.ev('window.__audio.sound.source()');
  if (pending && measured.audible) throw new CannotRun(`${pair} ${name}: speech outlasted its ${seconds}s recording (${await s.ev('window.__audio.sound.state()')}), ${measured.wav}`);
  runRows.push({ pair, case: name, result: caseResult(measured.audible, messages, s.noVoiceMessages, source), ...measured, feedback, quiet, pending, source });
  console.log(`${pair} ${name}: ${runRows.at(-1).result}, peak=${measured.peak.toFixed(5)}, voiced=${Math.round(measured.voicedMs)}ms, source=${source}, feedback=${feedback || '(none)'}`);
}

async function positiveControl(s) {
  await s.cdp.send('Page.navigate', { url: s.base + BLANK });
  if (!(await until(() => s.ev('!!window.__audio && document.readyState === "complete"'), FIND_MS))) throw new CannotRun('The control page did not load');
  await s.ev(`(() => {
    const button = document.createElement('button');
    button.id = 'audio-positive'; button.textContent = 'Audio capture positive control';
    button.style.cssText = 'position:fixed;left:20px;top:60px;width:250px;height:100px';
    button.addEventListener('click', async () => {
      const ctx = new AudioContext(); await ctx.resume();
      const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
      oscillator.frequency.value = 440; gain.gain.value = 0.5;
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(); oscillator.stop(ctx.currentTime + 1.2);
      oscillator.onended = () => ctx.close();
    });
    document.body.append(button);
  })()`);
  await s.measure();
  const quiet = await record(s, 'control-quiet', 4);
  if (quiet.peak > 0.05) throw new CannotRun(`Positive-control baseline is contaminated: ${quiet.wav}`);
  const tone = await record(s, 'control-tone', 6, () => s.tap({ sel: '#audio-positive' }, 'positive control'));
  runRows.push({ pair: 'control', case: 'WebAudio tone', result: tone.audible ? 'AUDIBLE' : 'RIG-FAIL', ...tone, quiet, feedback: '' });
  if (!tone.audible) throw new CannotRun(`Positive control is not audible: peak=${tone.peak}, voiced=${tone.voicedMs} ms, ${tone.wav}; the app has not been tested.`);
}

const TAB_LABELS = {
  en: { learn: 'Words', grammar: 'Grammar', practice: 'Practice', sentences: 'Sentences', stats: 'Stats', speak: 'Speak', settings: 'Settings' },
  hu: { learn: 'Szavak', grammar: 'Nyelvtan', practice: 'Gyakorlás', sentences: 'Mondatok', stats: 'Statisztika', speak: 'Beszéd', settings: 'Beállítások' },
};

async function tab(s, source, name) {
  await s.find({ sel: '#no-such-control' }, 1500); // find() dismisses a tip or notice that sits in front
  await s.ev('document.activeElement?.blur()');
  await until(async () => !/mInputShown=true/.test(await s.device.shell('dumpsys input_method | grep -m1 mInputShown')), 10000);
  const spec = { sel: `[role="tab"][aria-label=${JSON.stringify(TAB_LABELS[source][name])}]` };
  for (let i = 0; i < 3 && !(await s.find(spec, 800)); i++) {
    if (await s.find(testId('grammar-back'), 800)) await s.tap(testId('grammar-back'), 'grammar Back');
    else if (await s.find(testId('mock-close'), 800)) {
      await s.tap(testId('mock-close'), 'Close exam');
      await s.tap(testId('mock-leave'), 'Leave exam');
    } else break;
  }
  let visibleSince = 0;
  if (!(await until(async () => {
    const editing = await s.ev(`(() => { const e = document.activeElement; if (e && /INPUT|TEXTAREA/.test(e.tagName)) { e.blur(); return true; } return false; })()`);
    const visible = await s.ev(`!!window.__audio.find(${JSON.stringify(spec)})`);
    if (editing || !visible) { visibleSince = 0; return false; }
    visibleSince ||= Date.now();
    return Date.now() - visibleSince >= 1000;
  }, FIND_MS, 300))) throw new Error(`${name} tab remained hidden after dismissing the keyboard`);
  await s.tap(spec, `${name} tab`);
}

async function screen(s, pair, names, steps) {
  try {
    await steps();
  } catch (e) {
    if (/record|scrcpy|baseline|speech never|speech outlasted|^CDP|WebSocket/i.test(e.message)) throw e;
    const page = await s.ev('location.pathname + ": " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 200)').catch(() => '(page unavailable)');
    const shot = await s.cdp.send('Page.captureScreenshot').catch(() => null);
    if (shot) fs.writeFileSync(path.join(OUT, `${pair}-${names[0].replace(/[^a-z0-9-]/gi, '-')}-skipped.png`), Buffer.from(shot.data, 'base64'));
    for (const name of names) if (!runRows.some((r) => r.pair === pair && r.case === name)) runRows.push({ pair, case: name, result: 'SKIPPED', reason: `${shortError(e)}; ${page}` });
  }
}

async function learnCards(s, count) {
  for (let i = 0; i < count; i++) {
    for (const id of ['learn-ask-new-10', 'learn-more-new']) if (await s.find(testId(id), 1200)) await s.tap(testId(id), 'More new words');
    const sentence = await s.find(testId('sentence-speak'), 800);
    if (sentence) {
      await advanceSentence(s);
    }
    await s.tap({ sel: '[data-testid="learn-dock"] [role="button"]' }, 'Check');
    await s.tap(testId('pcic-grade-good'), 'Good (learn this card)');
  }
}

// Reading and Sentences require known vocabulary AND unlocked conjugations. A fresh guest has neither.
// Prepare a real present-tense lesson through its UI, using the authored exercise answers as test fixtures.
// No database writes or web seed hooks: all progress is earned by the same controls a learner uses.
const fixtureText = (s) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

async function preparePresent(s, source) {
  const lesson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/games/grammar/es/presente-regular.json'), 'utf8'));
  const overlay = source === 'hu' ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/games/grammar-hu/es/presente-regular.json'), 'utf8')) : {};
  for (const kind of ['choice', 'form', 'why', 'match']) {
    await tab(s, source, 'grammar');
    await s.tap(testId('grammar-topic-presente-regular'), 'present-tense fixture lesson');
    await s.tap(testId(`grammar-start-${kind}`), `present-tense ${kind} fixture`);
    let finished = false;
    for (let turn = 0; turn < 60; turn++) {
      if (await s.find(testId('grammar-score'), 400)) { finished = true; break; }
      const rawText = await s.ev('document.body.innerText');
      const text = fixtureText(rawText);
      if (kind === 'match') {
        const item = lesson.items.find((i) => i.kind === 'match');
        for (let i = 0; i < item.pairs.length; i++) {
          await s.tap(testId(`match-left-${i}`), 'match fixture left');
          const right = await s.ev(`(() => {
            const wanted = ${JSON.stringify(fixtureText(item.pairs[i].es))};
            const norm = t => t.normalize('NFC').toLowerCase().replace(/[^\\p{L}\\p{N}]/gu, '');
            return [...document.querySelectorAll('[data-testid^="match-right-"]')].find(e => norm(e.innerText) === wanted)?.getAttribute('data-testid');
          })()`);
          if (!right) throw new Error('The authored match pair was not visible');
          await s.tap(testId(right), 'match fixture right');
        }
      } else if (kind === 'form') {
        const formText = fixtureText(rawText.replace(/\([^)]*\)/g, ''));
        const item = lesson.items.find((i) => i.kind === kind && formText.includes(fixtureText(`${i.verb} · ${i.person}`)));
        if (!item) throw new Error('The visible form prompt did not match the authored fixture');
        await s.tap(testId('formInput'), 'form fixture input');
        await s.ev('document.querySelector(\'[data-testid="formInput"]\').focus()');
        await s.cdp.send('Input.insertText', { text: item.answer });
        if (await s.ev('document.querySelector(\'[data-testid="formInput"]\').value') !== item.answer) throw new Error('The fixture answer did not reach the form input');
        await s.tap(testId('formCheck'), 'form fixture Check');
      } else {
        const item = lesson.items.find((i) => (i.kind || 'choice') === kind && text.includes(fixtureText(i.sentence || i.es)));
        if (!item) throw new Error(`The visible ${kind} prompt did not match the authored fixture`);
        const correct = item.options[kind === 'why' ? item.correctIndex : item.correct];
        const values = typeof correct === 'string' ? [correct] : [...Object.values(correct.text), overlay[correct.text.en]].filter(Boolean);
        const answers = values.map(fixtureText);
        const marked = await s.ev(`(() => {
          const norm = t => t.normalize('NFC').toLowerCase().replace(/[^\\p{L}\\p{N}]/gu, '');
          const options = [...document.querySelectorAll('[data-testid="grammar-option"]')];
          options.forEach(e => e.removeAttribute('data-audio-fixture-option'));
          const option = options.find(e => ${JSON.stringify(answers)}.some(a => norm(e.innerText).endsWith(a)));
          if (!option) return false; option.setAttribute('data-audio-fixture-option', '1'); return true;
        })()`);
        if (!marked) throw new Error('The authored answer was not among the visible options');
        await s.tap({ sel: '[data-audio-fixture-option="1"]' }, `${kind} fixture answer`);
      }
      await s.tap(testId('grammar-next'), `${kind} fixture Next`);
    }
    if (!finished) throw new Error(`${kind} fixture did not finish`);
    const score = await s.ev('document.querySelector(\'[data-testid="grammar-score"]\').innerText');
    const ratio = /(\d+)\s*\/\s*(\d+)/.exec(score);
    if (!ratio || !Number(ratio[2]) || Number(ratio[1]) / Number(ratio[2]) < 0.8) throw new Error(`${kind} fixture did not unlock progress: ${score}`);
    console.log(`Present-tense fixture (${source}): ${kind} ${ratio[1]}/${ratio[2]}`);
  }
}

// Reading and Sentences need words the learner has really answered. At A1 a new word goes through the beginner flow
// (intro card, matching window, a recall card due tomorrow: lib/learn/a1Flow.ts), so no A1 word is learned within one run,
// and the A2 deck's first cards never give a sentence made only of learned words (checked with the real
// pickReadingWords: 0 usable sentences for the first 400 A2 words, 3 usable from the first 5 A1 words with the
// present tense). So: turn the beginner intro card off in Settings, switch the Learn level to A1 with the level
// picker, and grade the A1 cards as plain typing cards. All through the UI.
async function prepareReading(s, source) {
  await preparePresent(s, source);
  await tab(s, source, 'settings');
  await s.tap({ text: source === 'hu' ? 'Tanulás' : 'Learning' }, 'Learning settings');
  await s.tap(testId('settings-intro-card'), 'beginner intro card switch');
  await s.ev('history.back()');
  await tab(s, source, 'learn');
  await s.tap(testId('learn-level-chip'), 'level chip');
  await s.tap(testId('level-row-A1'), 'A1 level');
  for (let count = 0; count < 60;) {
    await tab(s, source, 'learn');
    await learnCards(s, 15);
    count += 15;
    s.learned = count;
    await tab(s, source, 'practice');
    await s.tap(testId('practice-mode-reading'), 'Reading fixture check');
    if (await s.find(testId('practice-speak'), 10000)) {
      console.log(`Reading fixture ready (${source}), ${count} A1 cards graded through UI and present tense completed.`);
      return;
    }
  }
  throw new Error('Reading remained empty after completing present tense and grading 60 A1 cards through the UI');
}

async function advanceSentence(s) {
  for (const id of ['new-word-next', 'sentences-more']) {
    if (await s.find(testId(id), 1200)) { await s.tap(testId(id), id); return; }
  }
  const dock = { sel: '[data-testid="learn-dock"] [role="button"]' };
  if (await s.find(dock, 400)) {
    await s.tap(dock, 'sentence Check');
    await s.tap(testId('sentence-grade-good'), 'Knew it after seeing the answer');
    await s.tap(dock, 'sentence Next');
    return;
  }
  // A tile card has no dock or tile testID. Mark one existing, unnamed tile for locating only,
  // tap it, reveal the correct answer, then use the real Knew it override to finish the rung.
  const marked = await s.ev(`(() => {
    const speak = document.querySelector('[data-testid="sentence-speak"]');
    let card = speak?.parentElement;
    while (card?.parentElement && card.querySelectorAll('[role="button"]').length < 3) card = card.parentElement;
    const tile = card && [...card.querySelectorAll('[role="button"]')].find(e =>
      !e.hasAttribute('aria-label') && !e.hasAttribute('data-testid') &&
      !/^(Check|Ellenőrzés|Next|Tovább)/i.test(e.innerText.trim()));
    if (!tile) return false;
    tile.setAttribute('data-audio-smoke-tile', '1'); return true;
  })()`);
  if (!marked) throw new Error('No reachable tile or sentence action');
  await s.tap({ sel: '[data-audio-smoke-tile="1"]' }, 'sentence tile');
  await s.tap({ text: s.source === 'hu' ? 'Ellenőrzés' : 'Check' }, 'sentence Check');
  await s.tap(testId('sentence-grade-good'), 'Knew it after seeing the answer');
  await s.tap({ text: s.source === 'hu' ? 'Tovább →' : 'Next →' }, 'sentence Next');
}

async function walkPair(s, source) {
  const pair = `${source}-es`;
  s.source = source;
  s.learned = 0;
  await s.cdp.send('Storage.clearDataForOrigin', { origin: s.base, storageTypes: 'all' });
  await s.open('/', testId(`onboarding-lang-${source}`));
  await installFeedbackObserver(s);
  await s.tap(testId(`onboarding-lang-${source}`), 'source language');
  await s.tap(testId('onboarding-target-es'), 'Spanish target');
  await s.tap(testId('onboarding-start'), 'Get started');
  await s.tap(testId('onboarding-intro-start'), 'intro');
  await s.tap(testId('onboarding-theme-next'), 'theme');
  // Not A1: its new words start on an intro card without a typing field (lib/learn/introCard.ts).
  await s.tap(testId('level-row-A2'), 'A2');

  if (!s.readingOnly) await screen(s, pair, ['Learn word', 'Learn revealed answer'], async () => {
    let learned = 0;
    // Single-phoneme prompts (the first card is "I") can genuinely be shorter than 200 ms.
    // Learn short prompts through the UI first; test the same speaker on a substantive word.
    for (let i = 0; i < 40; i++) {
      for (const id of ['learn-ask-new-10', 'learn-more-new']) {
        if (await s.find(testId(id), 1200)) await s.tap(testId(id), 'More new words');
      }
      if (await s.find(testId('sentence-speak'), 1200)) await advanceSentence(s);
      const prompt = await until(() => s.ev(`(() => {
        const card = document.querySelector('[data-testid="learn-card"]');
        const word = card && [...card.querySelectorAll('*')].find(e => !e.children.length &&
          (!e.closest('[role="button"]') || e.closest('[role="button"]') === card) && parseFloat(getComputedStyle(e).fontSize) >= 28 && (e.innerText || '').trim());
        return word?.innerText.trim() || '';
      })()`), FIND_MS);
      if (!prompt) throw new Error('The Learn prompt was not visible');
      if (prompt.length >= 8) { console.log(`${pair} Learn prompt selected through UI: ${prompt}`); break; }
      await s.tap({ sel: '[data-testid="learn-dock"] [role="button"]' }, 'Check short prompt');
      await s.tap(testId('pcic-grade-good'), 'Learn short prompt');
      learned++;
      if (i === 39) throw new Error('No substantive Learn prompt was reachable within 40 cards');
    }
    await audioCase(s, pair, 'Learn word', { sel: `[role="button"][aria-label=${JSON.stringify(source === 'hu' ? 'Hang lejátszása' : 'Play audio')}]` });
    await s.tap({ sel: '[data-testid="learn-dock"] [role="button"]' }, 'Check');
    for (let i = 0; i < 30; i++) {
      const answer = await until(() => s.ev('document.querySelector(\'[data-testid="pcic-correct-answer"]\')?.textContent.trim() || ""'), FIND_MS);
      if (answer && answer.length >= 6) { console.log(`${pair} Revealed answer selected through UI: ${answer}`); break; }
      await s.tap(testId('pcic-grade-good'), 'Learn short revealed answer');
      learned++;
      for (const id of ['learn-ask-new-10', 'learn-more-new']) if (await s.find(testId(id), 1200)) await s.tap(testId(id), 'More new words');
      if (await s.find(testId('sentence-speak'), 1200)) await advanceSentence(s);
      await s.tap({ sel: '[data-testid="learn-dock"] [role="button"]' }, 'Check next answer');
      if (i === 29) throw new Error('No substantive revealed answer was reachable within 30 cards');
    }
    // The revealed answer's button shares its row with pcic-correct-answer, unlike the prompt speaker.
    await audioCase(s, pair, 'Learn revealed answer', testId('pcic-correct-speak'));
    await s.tap(testId('pcic-grade-good'), 'Good');
    learned++;
    if (!s.learnOnly && learned < 6) await learnCards(s, 6 - learned);
    s.learned = Math.max(learned, s.learnOnly ? learned : 6);
  });
  if (s.learnOnly) return;
  try {
    await prepareReading(s, source);
  } catch (e) {
    console.log(`Reading/Sentences fixture unavailable (${pair}): ${shortError(e)}`);
    const shot = await s.cdp.send('Page.captureScreenshot').catch(() => null);
    if (shot) fs.writeFileSync(path.join(OUT, `${pair}-fixture-failure.png`), Buffer.from(shot.data, 'base64'));
  }
  await screen(s, pair, ['Dictation speak', 'Dictation replay', 'Practice reading'], async () => {
    await tab(s, source, 'practice');
    await s.tap(testId('practice-mode-dictation'), 'Dictation mode');
    // Reveal through Check so the fixture can select an utterance long enough for the fixed 200 ms threshold.
    // Both buttons remain present and call the same play handler after Check.
    for (let i = 0; i < 30; i++) {
      if (await s.find(testId('dictation-again'), 400)) await s.tap(testId('dictation-again'), 'new dictation round');
      await s.tap(testId('dictation-input'), 'dictation input');
      await s.device.shell('input text x');
      await s.tap(testId('dictation-check'), 'dictation Check');
      const answer = await s.ev('document.querySelector(\'[data-testid="dictation-answer"]\')?.textContent.trim() || ""');
      if (answer.length >= 6) { console.log(`${pair} Dictation answer selected through UI: ${answer}`); break; }
      await s.tap(testId('dictation-next'), 'next dictation word');
      if (i === 29) throw new Error('No substantive dictation utterance was reachable within 30 turns');
    }
    await audioCase(s, pair, 'Dictation speak', testId('dictation-speak'));
    await audioCase(s, pair, 'Dictation replay', testId('dictation-replay'));
    await s.tap(testId('practice-mode-reading'), 'Reading mode');
    await audioCase(s, pair, 'Practice reading', testId('practice-speak'), 35);
  });
  await screen(s, pair, ['Sentences listening'], async () => {
    await tab(s, source, 'sentences');
    for (let i = 0; i < 100; i++) {
      // The input can scroll the speaker off screen. Detect the actual rung, then expose its speaker;
      // a visibility-only test here would answer and skip the listening rung without measuring it.
      if (await s.ev('!!document.querySelector(\'[data-testid="sentence-listen-play"]\')')) break;
      await advanceSentence(s);
    }
    if (!(await s.ev('!!document.querySelector(\'[data-testid="sentence-listen-play"]\')'))) {
      const screenText = await s.ev('(document.querySelector(\'[data-testid="sentences-screen"]\')?.innerText || "no sentences-screen").replace(/\\s+/g, " ").slice(0, 240)');
      throw new Error(`no listening step reached in 100 steps; the Sentences screen: ${screenText}`);
    }
    await audioCase(s, pair, 'Sentences listening', testId('sentence-listen-play'));
  });
  if (s.readingOnly) return;
  await screen(s, pair, ['Grammar example', 'Grammar read aloud', 'Grammar dictation'], async () => {
    await tab(s, source, 'grammar');
    await s.tap(testId('grammar-topic-ser-estar'), 'ser-estar lesson');
    await audioCase(s, pair, 'Grammar example', testId('lessonbody-speak'));
    await audioCase(s, pair, 'Grammar read aloud', testId('speakToggle'), 120);
    await s.tap(testId('grammar-start-dictation'), 'Grammar dictation');
    await audioCase(s, pair, 'Grammar dictation', testId('dictation-play'));
  });
  await screen(s, pair, ['Mock exam listening'], async () => {
    // Return through the lesson's actual Back button, then through the Stats tab.
    if (await s.find(testId('grammar-back'), 1000)) await s.tap(testId('grammar-back'), 'lesson Back');
    await tab(s, source, 'stats');
    await s.tap(testId('mock-exam-start-A1'), 'A1 mock exam');
    await s.tap(testId('mock-begin'), 'Begin exam');
    for (let i = 0; i < 120; i++) {
      if (await s.find(testId('mock-play'), 300)) break;
      if (await s.find(testId('mock-start-paper'), 300)) await s.tap(testId('mock-start-paper'), 'Start paper');
      else await s.tap(testId('mock-next-task'), 'Next exam task');
    }
    await audioCase(s, pair, 'Mock exam listening', testId('mock-play'), 35);
    await s.tap(testId('mock-close'), 'Close exam');
    await s.tap(testId('mock-leave'), 'Leave exam');
  });
  await screen(s, pair, ['Speak story line'], async () => {
    await tab(s, source, 'speak');
    await s.tap({ sel: '[data-testid^="speech-story-"]' }, 'first story');
    if (await s.find(testId('speech-mode-type'), 1000)) await s.tap(testId('speech-mode-type'), 'type mode');
    await s.tap(testId('speech-get-ready'), 'Get ready');
    await s.tap(testId('speech-start'), 'Start story after the preparation screen');
    await audioCase(s, pair, 'Speak story line', { sel: '[data-testid^="speech-listen-"]' });
  });
}

function printResults() {
  console.log('\npair | case | result | sound from | peak | voiced ms | feedback / reason');
  console.log('--- | --- | --- | --- | ---: | ---: | ---');
  for (const r of runRows) console.log(`${r.pair} | ${r.case} | ${r.result} | ${r.source ?? '-'} | ${r.peak?.toFixed(5) ?? '-'} | ${r.voicedMs === undefined ? '-' : Math.round(r.voicedMs)} | ${(r.feedback || r.reason || '(none)').replaceAll('|', '/')}`);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(runRows, null, 2));
  console.log(`WAV recordings and logs: ${OUT}`);
}

function parseArgs(argv) {
  const options = { avd: 'kimacha_smoke', dist: path.join(OUT, 'export'), build: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-build') options.build = false;
    else if (a === '--learn-only') options.learnOnly = true;
    else if (a === '--reading-only') options.readingOnly = true;
    else if (a === '--avd' && argv[i + 1]) options.avd = argv[++i];
    else if (a === '--dist' && argv[i + 1]) { options.dist = path.resolve(argv[++i]); options.build = false; }
    else throw new CannotRun(`unknown or incomplete option ${a}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (typeof WebSocket === 'undefined') throw new CannotRun('Node 22 or newer is needed');
  await checkScrcpy();
  if (!fs.existsSync(ADB)) throw new CannotRun('Android SDK adb is missing; install platform-tools and set ANDROID_HOME.');
  fs.mkdirSync(OUT, { recursive: true });
  console.log(`WAV recordings and logs: ${OUT}`);
  if (options.build) await buildExport(options.dist);
  if (!fs.existsSync(path.join(options.dist, 'index.html'))) throw new CannotRun(`no web export in ${options.dist}`);
  const noVoiceMessages = readNoVoiceMessages();
  const { device, started } = await acquireEmulator(options.avd);
  if (!(await device.shell('pidof com.android.settings').catch(() => ''))) addCleanup('stop Android Sound settings', () => device.shell('am force-stop com.android.settings'));
  addCleanup('remove the device UI dump', () => device.shell('rm -f /data/local/tmp/kimacha-audio-settings.xml'));
  let volume = await device.shell('cmd media_session volume --stream 3 --get');
  const volumeMax = Number(/range \[\d+\.\.(\d+)\]/i.exec(volume)?.[1]);
  if (!volumeMax) throw new CannotRun('Cannot read media volume range');
  // A read-only AVD boots muted on this image. Prepare only a device we started ourselves.
  if (started) {
    await setCaptureVolume({ device, maxVolume: volumeMax }, volumeMax);
    volume = await device.shell('cmd media_session volume --stream 3 --get');
    console.log(`Started-device media volume initialized to ${volumeMax}.`);
  }
  console.log(`Media stream volume: ${volume}`);
  const level = /volume is (\d+)/i.exec(volume);
  if (!level) throw new CannotRun('Could not read media stream volume');
  if (Number(level[1]) === 0) { console.log('FAIL: media stream volume is 0; the device is muted.'); return 1; }
  console.log(`Network probe (device, not host): ${await device.shell('ping -c 1 -W 5 8.8.8.8').catch((e) => shortError(e))}`);
  for (const [scope, name] of [['global', ERROR_DIALOGS_SETTING]]) {
    const before = await device.shell(`settings get ${scope} ${name}`);
    addCleanup(`restore ${name}`, () => device.shell(before === 'null' ? `settings delete ${scope} ${name}` : `settings put ${scope} ${name} ${before}`));
    await device.shell(`settings put ${scope} ${name} 1`);
  }
  const playDisabled = (await device.shell(`pm list packages -d ${PLAY}`)).includes(PLAY);
  if (!playDisabled) {
    addCleanup('restore Play', () => device.shell(`pm enable ${PLAY}`));
    await device.shell(`pm disable-user --user 0 ${PLAY}`);
  }
  if (!(await device.shell(`pidof ${CHROME}`).catch(() => ''))) addCleanup('stop Chrome', () => device.shell(`am force-stop ${CHROME}`));
  // Calibrate before opening our Chrome tab: switching to Settings can freeze a background Chrome renderer.
  await calibrateCaptureRoute({ device, volume: Number(level[1]), maxVolume: volumeMax, cdp: null });
  const appPort = await serve(options.dist);
  const base = `http://localhost:${appPort}`;
  const devtoolsPort = (await device.adb(['forward', 'tcp:0', 'localabstract:chrome_devtools_remote'])).trim();
  const unlessGone = (e) => { if (!/not found/.test(String(e.stderr ?? e.message))) throw e; };
  addCleanup('remove Chrome debugging forward', () => device.adb(['forward', '--remove', `tcp:${devtoolsPort}`]).catch(unlessGone));
  await device.adb(['reverse', `tcp:${appPort}`, `tcp:${appPort}`]);
  addCleanup('remove reverse port', () => device.adb(['reverse', '--remove', `tcp:${appPort}`]).catch(unlessGone));
  const cdp = await openTab(device, devtoolsPort, base);
  console.log(`${options.avd} (${device.serial}, ${started ? 'started here' : 'already running'}), export ${options.dist}`);
  const s = new Session(device, cdp, base);
  s.volume = Number(level[1]);
  s.maxVolume = volumeMax;
  s.learnOnly = options.learnOnly;
  s.readingOnly = options.readingOnly;
  s.noVoiceMessages = noVoiceMessages;
  await s.readScreenSize();
  await positiveControl(s);
  if (options.learnOnly) console.log('PARTIAL DIAGNOSTIC: only the two Learn speakers per pair are selected; this cannot return a full pass.');
  for (const source of ['hu', 'en']) await walkPair(s, source);
  return resultCode(runRows) || (options.learnOnly || options.readingOnly ? 3 : 0);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => void finish(2, `Stopped by ${signal}.`));
setTimeout(() => void finish(2, `SMOKE CANNOT RUN: the time limit of ${RUN_MS / 60000} min ran out.`), RUN_MS).unref();
main().then((code) => finish(code), (e) => finish(2, `SMOKE CANNOT RUN: ${shortError(e)}`));

