// The emulator over adb, for scripts/emulator/check.mjs: start it, look at the screen, tap, type.
// The screen is read with uiautomator: React Native writes every testID there as resource-id.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

export const PKG = 'com.kimachaapp.kimacha.app';
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
const ADB = path.join(SDK, 'platform-tools', 'adb');
const run = promisify(execFile);
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The check itself could not run: no verdict on the app. */
export class CannotRun extends Error {}

/** Polls until `fn` gives something truthy; null when the time is over. */
export async function until(fn, ms, step = 300) {
  for (const end = Date.now() + ms; ; ) {
    const value = await fn();
    if (value) return value;
    if (Date.now() >= end) return null;
    await sleep(step);
  }
}

const unescape = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The nodes of a uiautomator dump, in drawing order. */
export function parseDump(xml) {
  const nodes = [];
  const open = []; // for every parent: is it decoration (testID "decor-...")
  for (const [tag] of xml.matchAll(/<node [^>]*>|<\/node>/g)) {
    if (tag === '</node>') { open.pop(); continue; }
    const attr = (name) => unescape(new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? '');
    const [x1, y1, x2, y2] = (attr('bounds').match(/-?\d+/g) ?? [0, 0, 0, 0]).map(Number);
    const id = attr('resource-id').replace(/^.*:id\//, '');
    const decor = id.startsWith('decor-') || open[open.length - 1] === true;
    if (!tag.endsWith('/>')) open.push(decor);
    nodes.push({
      id,
      decor,
      text: attr('text'),
      desc: attr('content-desc'),
      cls: attr('class').split('.').pop(),
      pkg: attr('package'),
      clickable: attr('clickable') === 'true',
      enabled: attr('enabled') === 'true',
      focused: attr('focused') === 'true',
      scrollable: attr('scrollable') === 'true',
      password: attr('password') === 'true',
      x1, y1, x2, y2,
    });
  }
  return nodes;
}

/** A screen as text, for the log: what has a name or a text, and where it is. */
export const describe = (nodes) => nodes.filter((n) => n.id || n.text || n.desc || n.focused || n.cls === 'EditText')
  .map((n) => `${n.cls}${n.id ? `#${n.id}` : ''} [${n.x1},${n.y1}-${n.x2},${n.y2}]${n.clickable ? ' tap' : ''}${n.focused ? ' FOCUS' : ''}${n.enabled ? '' : ' off'}${n.text || n.desc ? ` "${(n.text || n.desc).slice(0, 70)}"` : ''}${n.pkg === PKG ? '' : ` (${n.pkg})`}`).join('\n');

export class Device {
  constructor(serial, outDir) {
    this.serial = serial;
    this.outDir = outDir;
    fs.mkdirSync(outDir, { recursive: true });
  }

  async adb(args, { timeout = 60_000, binary = false } = {}) {
    const { stdout } = await run(ADB, ['-s', this.serial, ...args], { timeout, maxBuffer: 256 << 20, encoding: binary ? 'buffer' : 'utf8' });
    return stdout;
  }

  /** A command on the phone; an error of the command itself counts as no output. */
  async sh(command, opts) {
    return (await this.adb(['shell', `${command}`], opts).catch((e) => (e.killed ? Promise.reject(e) : String(e.stdout ?? '')))).trim();
  }

  /** Starts the emulator with the given screen, waits until it has calmed down, and sets it up like Kálmán's phone. */
  static async start({ avd, port, width, height, density, outDir }) {
    const serial = `emulator-${port}`;
    const log = fs.openSync(path.join(outDir, 'emulator.log'), 'w');
    // the screen, the room and the memory are in the AVD's own settings: the emulator's options for them differ from version to version
    const home = process.env.ANDROID_AVD_HOME || ['.config/.android/avd', '.android/avd'].map((p) => path.join(os.homedir(), p)).find((p) => fs.existsSync(path.join(p, `${avd}.avd`)));
    if (!home) throw new CannotRun(`no AVD "${avd}"`);
    const config = path.join(home, `${avd}.avd`, 'config.ini');
    const own = { 'hw.lcd.width': width, 'hw.lcd.height': height, 'hw.lcd.density': density, 'hw.ramSize': '4096', 'hw.cpu.ncore': 4, 'disk.dataPartition.size': '8G', 'hw.keyboard': 'no', 'hw.mainKeys': 'no', 'showDeviceFrame': 'no', 'skin.name': `${width}x${height}`, 'skin.path': `${width}x${height}` };
    const kept = fs.readFileSync(config, 'utf8').split(/\r?\n/).filter((l) => l && !(l.split('=')[0].trim() in own));
    fs.writeFileSync(config, [...kept, ...Object.entries(own).map(([k, v]) => `${k}=${v}`), ''].join('\n'));
    const child = spawn(path.join(SDK, 'emulator', 'emulator'),
      ['-avd', avd, '-port', String(port), '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-gpu', 'swiftshader_indirect'],
      { stdio: ['ignore', log, log], detached: true, env: { ...process.env, ANDROID_AVD_HOME: home } });
    const said = () => fs.readFileSync(path.join(outDir, 'emulator.log'), 'utf8').split('\n').slice(-15).join('\n');
    const d = new Device(serial, outDir);
    d.child = child;
    const up = await until(async () => {
      if (child.exitCode !== null) throw new CannotRun(`the emulator closed while starting:\n${said()}`);
      return (await d.adb(['shell', 'getprop sys.boot_completed'], { timeout: 10_000 }).catch(() => '')).trim() === '1';
    }, 8 * 60_000, 2000);
    if (!up) throw new CannotRun(`the emulator did not start in 8 minutes:\n${said()}`);
    // Right after the start Android restarts its adb now and then, and "root" meets a closed connection: asked until it is so.
    const root = await until(async () => {
      if ((await d.sh('id -u', { timeout: 10_000 }).catch(() => '')) === '0') return true;
      await d.adb(['root'], { timeout: 15_000 }).catch(() => {});
      return false;
    }, 2 * 60_000, 3000);
    if (!root) throw new CannotRun('no root on the emulator in 2 minutes');
    await d.setUp({ width, height, density });
    return d;
  }

  async setUp({ width, height, density }) {
    // three buttons at the bottom, as on Kálmán's phone
    await this.sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton');
    await this.sh(`wm size ${width}x${height}; wm density ${density}`);
    for (const s of ['global window_animation_scale 0', 'global transition_animation_scale 0', 'global animator_duration_scale 0',
      'secure show_ime_with_hard_keyboard 1', // without it the emulator never shows its keyboard
      'global hide_error_dialogs 1', 'system screen_off_timeout 1800000', 'global stay_on_while_plugged_in 7', 'secure spell_checker_enabled 0']) await this.sh(`settings put ${s}`);
    // Android samples the memory of 1 in 128 app starts (GWP-ASan). On x86 its own walk through the stack fails inside Hermes, and
    // the app closes: once in about 120 starts here, not a fault of the app (phones are ARM).
    await this.sh('setprop libc.debug.gwp_asan.process_sampling.app_default 0; setprop libc.debug.gwp_asan.process_sampling.com.kimachaapp.kimacha.app 0');
    // Only the machine that runs the check: nothing of a test may reach the live server (crash reports, usage), and nothing
    // from outside may change the phone in the middle of a run.
    await this.sh('iptables -I OUTPUT -d 10.0.2.2 -j ACCEPT; iptables -I OUTPUT 2 -o lo -j ACCEPT; iptables -A OUTPUT -j REJECT; ip6tables -I OUTPUT -o lo -j ACCEPT; ip6tables -A OUTPUT -j REJECT');
    for (const pkg of ['com.android.vending', 'com.google.android.googlequicksearchbox', 'com.android.chrome']) await this.sh(`pm disable-user --user 0 ${pkg}`);
    await this.sh('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
    await sleep(30_000);
    await until(async () => Number((await this.sh('cat /proc/loadavg')).split(' ')[0]) < 6, 4 * 60_000, 3000);
    const nav = await this.navBarTop();
    this.height = height;
    this.width = width;
    this.dp = density / 160;
    if (!nav || height - nav < 40 * this.dp) throw new CannotRun(`the three-button bar is not there (top ${nav} of ${height})`);
    this.navTop = nav;
    console.log(`${width}x${height} @${density}, Android ${await this.sh('getprop ro.build.version.release')}, buttons from y=${nav}, load ${await this.sh('cat /proc/loadavg')}`);
  }

  dpHeight() {
    return this.height / this.dp;
  }

  async stop() {
    await this.adb(['emu', 'kill'], { timeout: 15_000 }).catch(() => {});
    await until(() => this.child.exitCode !== null, 20_000);
    try { process.kill(-this.child.pid, 'SIGKILL'); } catch { /* gone already */ }
  }

  async insets(type) {
    const dump = await this.sh('dumpsys window displays');
    const m = [...dump.matchAll(new RegExp(`InsetsSource[^\\n]*?type=${type}[^\\n]*?frame=\\[(-?\\d+),(-?\\d+)\\]\\[(-?\\d+),(-?\\d+)\\][^\\n]*?visible=(true|false)`, 'g'))];
    return m.map((x) => ({ y1: Number(x[2]), y2: Number(x[4]), visible: x[5] === 'true' }));
  }

  async navBarTop() {
    const tops = (await this.insets('navigationBars')).filter((i) => i.visible && i.y2 > i.y1).map((i) => i.y1);
    return tops.length ? Math.min(...tops) : null;
  }

  /** The upper edge of the keyboard, null while it is closed. */
  async keyboardTop() {
    const open = (await this.insets('ime')).find((i) => i.visible && i.y2 > i.y1);
    return open ? open.y1 : null;
  }

  /** What is on the screen. uiautomator gives up while something moves, so it is asked again. */
  async screen(ms = 40_000) {
    let last = '';
    const xml = await until(async () => {
      last = await this.adb(['exec-out', 'uiautomator dump /data/local/tmp/ui.xml 2>&1; cat /data/local/tmp/ui.xml; rm -f /data/local/tmp/ui.xml'], { timeout: 45_000 }).catch((e) => String(e.message));
      return last.includes('<hierarchy') ? last : null;
    }, ms, 500);
    if (!xml) throw new Error(`the screen could not be read: ${last.slice(0, 200)}`);
    this.lastXml = xml;
    return parseDump(xml);
  }

  /** The first node that fits: { id } (string or RegExp), { text }, { cls }. */
  static pick(nodes, spec) {
    const fits = (want, value) => want === undefined || (want instanceof RegExp ? want.test(value) : want === value);
    return nodes.find((n) => fits(spec.id, n.id) && (spec.text === undefined || fits(spec.text, n.text) || fits(spec.text, n.desc)) && fits(spec.cls, n.cls) && n.x2 > n.x1 && n.y2 > n.y1);
  }

  async find(spec, ms = 30_000) {
    return until(async () => Device.pick(await this.screen(), spec), ms, 400);
  }

  async tapNode(n) {
    await this.sh(`input tap ${(n.x1 + n.x2) >> 1} ${(n.y1 + n.y2) >> 1}`);
  }

  async tap(spec, ms = 30_000) {
    const n = await this.find(spec, ms);
    if (!n) throw new Error(`not on the screen: ${JSON.stringify(spec, (_, v) => (v instanceof RegExp ? String(v) : v))}`);
    await this.tapNode(n);
    return n;
  }

  /** Letters through the keyboard's connection; only plain ones (adb cannot send accents). */
  async type(text) {
    await this.sh(`input text '${text.replace(/ /g, '%s')}'`);
  }

  async shot(name) {
    const png = await this.adb(['exec-out', 'screencap', '-p'], { binary: true });
    fs.writeFileSync(path.join(this.outDir, `${name}.png`), png);
  }

  async pid() {
    return (await this.sh(`pidof ${PKG}`)) || null;
  }

  async launch() {
    await this.sh(`am start -W -n ${PKG}/.MainActivity`);
  }

  async open(route) {
    await this.sh(`am start -W -a android.intent.action.VIEW -d 'kimacha://${route}' ${PKG}`);
  }

  async kill() {
    await this.sh(`am force-stop ${PKG}`);
  }

  async install(apk) {
    await this.adb(['install', '-r', '-g', apk], { timeout: 8 * 60_000 });
  }

  async installedCode() {
    return Number(/versionCode=(\d+)/.exec(await this.sh(`dumpsys package ${PKG}`))?.[1] ?? 0);
  }

  /** Why the app died (or hung) since the log was last cleared; null = it did not. */
  async crash() {
    const crash = await this.adb(['logcat', '-d', '-b', 'crash']);
    // native code: the signal and the places in the code it came from
    if (/Fatal signal/.test(crash) && /kimacha/.test(crash)) return crash.split('\n').filter((l) => /Fatal signal|Abort message|#\d\d pc/.test(l)).slice(0, 24).map((l) => l.replace(/^.*?DEBUG\s*:\s*/, '')).join('\n');
    if (crash.includes(PKG)) return crash.split('\n').filter((l) => /FATAL|Abort message|Caused by|Error|Exception/.test(l)).slice(0, 4).join('\n') || crash.slice(0, 600);
    const anr = (await this.adb(['logcat', '-d', '-b', 'system', '-s', 'ActivityManager:E'])).split('\n').find((l) => l.includes(`ANR in ${PKG}`));
    return anr ?? null;
  }

  async clearLog() {
    await this.adb(['logcat', '-b', 'all', '-c']).catch(() => {});
  }

  async jsErrors() {
    const log = await this.adb(['logcat', '-d', '-b', 'main', '-s', 'ReactNativeJS:E']);
    return log.split('\n').filter((l) => l.includes('ReactNativeJS'));
  }

  /** One value from the app's database (the emulator is rooted). A statement that fails stops the check: unseen, it would test nothing. */
  async sql(query) {
    for (let i = 1; ; i++) {
      try {
        return (await this.adb(['shell', `sqlite3 /data/data/${PKG}/files/SQLite/kimacha.db "${query}"`])).trim();
      } catch (e) {
        const said = String(e.stderr || e.stdout || e.message).trim();
        if (i === 3 || !/locked|busy/i.test(said)) throw new Error(`the database said: ${said.slice(0, 300)}`);
        await sleep(1000);
      }
    }
  }
}
