// What a learner does in the app, for scripts/emulator/check.mjs: first start, a word, a typed answer; and what must hold on every screen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Device, PKG, sleep, until } from './device.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STORIES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/speech/stories.json'), 'utf8'));
/** Windows that open over a screen once: their "OK". */
const ONE_TIME = ['looks-sheet-close', 'steps-no', 'hu-accent-intro-close', 'learn-tip-ok'];
const CHECK = /^(learn-docked-action|speech-check|situations-check|smalltalk-check|dictation-check|exam-check|formcheck-check|grammar-check|.*-check)$/;
/** Fields that belong to no Check button. */
const NO_CHECK = /^(board-name|grammar-search-input)$/;

export class App {
  constructor(device) {
    this.d = device;
  }

  /** Starts the app and waits for its first screen. Returns the milliseconds until something of it could be seen. */
  async start() {
    const started = Date.now();
    await this.d.launch();
    if (!(await this.shown())) throw new Error('the app showed nothing in 60 s');
    return Date.now() - started;
  }

  async restart() {
    await this.d.kill();
    await sleep(1000);
    return this.start();
  }

  /** Something the learner can use is on the screen (not the start picture, not a spinner alone). */
  shown(ms = 60_000) {
    return until(async () => (await this.d.screen()).some((n) => n.pkg === PKG && n.clickable && n.x2 > n.x1), ms, 500);
  }

  /** The screen, with the one-time windows closed. */
  async screen() {
    for (let i = 0; ; i++) {
      const nodes = await this.d.screen();
      const over = ONE_TIME.map((id) => Device.pick(nodes, { id })).find(Boolean);
      if (!over || i === 5) return nodes;
      await this.d.tapNode(over);
      await sleep(700);
    }
  }

  async find(spec, ms = 20_000) {
    return until(async () => Device.pick(await this.screen(), spec), ms, 400);
  }

  /** What was found, once it has stopped moving: a tap would land beside it, which closes the keyboard. */
  async still(spec, ms) {
    let n = await this.find(spec, ms);
    for (let i = 0; n && i < 5; i++) {
      await sleep(250);
      const now = await this.find(spec, 2000);
      const stands = !now || (now.x1 === n.x1 && now.y1 === n.y1 && now.y2 === n.y2);
      n = now ?? n;
      if (stands) break;
    }
    return n;
  }

  async tap(spec, ms) {
    const n = await this.still(spec, ms);
    if (!n) throw new Error(`not on the screen: ${JSON.stringify(spec, (_, v) => (v instanceof RegExp ? String(v) : v))}`);
    await this.d.tapNode(await this.aboveKeys(n, spec));
    return n;
  }

  /** Taps what stands in a row that slides sideways (`row`), which may be past either edge of the screen. */
  async tapInRow(row, spec) {
    for (const way of [1, 1, 1, 1, -1, -1, -1, -1, -1, -1]) {
      const n = Device.pick(await this.screen(), spec);
      // an edge of it is not enough: the tap has to land on it
      if (n && n.x2 - n.x1 > 40 * this.d.dp) return this.tap(spec);
      const r = await this.find({ id: row });
      if (!r) break;
      const [y, mid, by] = [(r.y1 + r.y2) >> 1, (r.x1 + r.x2) >> 1, way * ((r.x2 - r.x1) >> 2)];
      await this.d.sh(`input swipe ${mid + by} ${y} ${mid - by} ${y} 400`);
      await sleep(900);
    }
    return this.tap(spec, 1000);
  }

  /** What may stand under the lower edge of a low phone: scrolls down to it. */
  async findBelow(spec) {
    let n = await this.find(spec, 8000);
    for (let i = 0; i < 4; i++) {
      // a strip of it is not enough to tap
      if (n && n.y2 - n.y1 > 30 * this.d.dp) return n;
      const x = this.d.width >> 1;
      await this.d.sh(`input swipe ${x} ${Math.round(this.d.height * 0.65)} ${x} ${Math.round(this.d.height * 0.35)} 400`);
      await sleep(900);
      n = await this.find(spec, 2000);
    }
    return n;
  }

  /** A learner cannot tap what the keyboard covers: they close it first. The node, where it is then. */
  async aboveKeys(n, spec) {
    const top = await this.d.keyboardTop();
    if (!top || (n.y1 + n.y2) / 2 < top) return n;
    await this.d.sh('input keyevent 4');
    await sleep(900);
    return (await this.find(spec, 5000)) ?? n;
  }

  async open(route, settle = 1500) {
    await this.d.open(route);
    await sleep(settle);
    if (!(await this.shown(30_000))) throw new Error(`${route || 'the Words tab'} showed nothing in 30 s`);
    return this.screen();
  }

  /** A new learner: Hungarian, learns Spanish, starts at `level`. `each` looks at every step. */
  async onboard({ level = 'A2', each = async () => {} } = {}) {
    for (const id of ['onboarding-lang-hu', 'onboarding-target-es', 'onboarding-know-level', 'onboarding-theme-next', `level-row-${level}`]) {
      const n = await this.find({ id }, 30_000);
      if (!n) throw new Error(`the first start stopped before "${id}"`);
      await each(id, this.d.lastXml);
      await this.d.tapNode(n);
      await sleep(700);
    }
    if (!(await this.field(30_000))) throw new Error('no word card with a field after the first start');
  }

  /** The answer field that is on the screen. */
  field(ms = 20_000) {
    return this.find({ cls: 'EditText' }, ms);
  }

  keyboard(ms = 12_000) {
    return until(() => this.d.keyboardTop(), ms, 250);
  }

  /**
   * What must hold on every screen; the faults as texts. Under the three buttons nothing may stand; a screen that broke shows the
   * cat (app-trouble); with the keyboard open the window must not have been pushed up.
   */
  faultsOf(nodes) {
    const own = nodes.filter((n) => n.pkg === PKG);
    const faults = [];
    if (!own.length) return ['the app is not on the screen'];
    if (own.some((n) => n.id === 'app-trouble')) faults.push('the screen broke: the app shows its error screen');
    for (const n of own) {
      if (n.decor || !(n.clickable || n.text) || n.scrollable || n.y2 <= n.y1) continue;
      if (n.y2 > this.d.navTop + 2 && n.y1 < this.d.height && !(n.y1 <= 0 && n.y2 >= this.d.height)) faults.push(`under the three buttons: "${(n.text || n.desc || n.id).slice(0, 60)}" ends at ${n.y2}, the buttons start at ${this.d.navTop}`);
    }
    return faults;
  }

  /**
   * A screen with an answer field: the keyboard comes (by itself with `auto`, else after a tap), stays, takes letters, the field and
   * Check stand above it, and the window was not pushed up. Leaves the letters in the field. `aside`: this screen takes Check away
   * on purpose when the room above the keyboard is too small for both (useAnswerAboveKeys); Enter answers then.
   */
  async typing({ auto = false, text = 'xyz', hold = 2500, check = true, aside = false } = {}) {
    const faults = [];
    let field = await this.field();
    if (!field) return ['there is no answer field'];
    if (!field.enabled) {
      // answered in an earlier check and kept: on to the next one
      await this.tapCheck();
      field = await this.find({ cls: 'EditText' });
      if (!field?.enabled) return ['the next question has no field to write in'];
    }
    let top = await this.keyboard(auto ? 12_000 : 1500);
    if (!top && auto) faults.push('the keyboard did not come by itself');
    if (!top) {
      // where it is now: the "Audio could not play" line can come in between and push the field down, and the tap would miss it
      await this.tapField((await this.still({ cls: 'EditText' })) ?? field);
      top = await this.keyboard();
      if (!top) return [...faults, 'the keyboard did not come after a tap on the field'];
    }
    await sleep(700);
    // The keyboard can be up without a field after the one before: a learner taps the new field then.
    field = (await this.find({ cls: 'EditText' }, 3000)) ?? field;
    if (!field.focused) {
      if (auto) faults.push('the keyboard is up, but the field does not have it');
      await this.tapField(field);
      await sleep(700);
    }
    if (check && NO_CHECK.test(field.id)) check = false;
    for (const end = Date.now() + hold; Date.now() < end; ) {
      if (!(await this.d.keyboardTop())) return [...faults, 'the keyboard closed by itself'];
      await sleep(250);
    }
    await this.d.type(text);
    await sleep(700);
    const nodes = await this.screen();
    top = await this.d.keyboardTop();
    if (!top) return [...faults, 'the keyboard closed while typing'];
    field = Device.pick(nodes, { cls: 'EditText' });
    if (!field) return [...faults, 'the field is gone while typing'];
    if (!field.text.toLowerCase().includes(text.toLowerCase())) faults.push(`the letters did not arrive: the field has "${field.text}" instead of "${text}"`);
    // Without a Check button Android itself moves the window until the writing is above the keys; the field's edge may stay under them.
    if (field.y2 > top + (check ? 2 : 10 * this.d.dp)) faults.push(`the field is behind the keyboard (it ends at ${field.y2}, the keyboard starts at ${top})`);
    const root = nodes.find((n) => n.id === 'root-frame');
    if (check && root && root.y2 < this.d.navTop - 4) faults.push(`the window was pushed up by the keyboard (its bottom is at ${root.y2})`);
    if (check) {
      const button = nodes.find((n) => CHECK.test(n.id) && n.y2 > n.y1);
      if (!button && aside) { /* Enter does it */ }
      else if (!button) faults.push('Check is not in sight while typing');
      else if (button.y2 > top + 2) faults.push(`Check is behind the keyboard (it ends at ${button.y2}, the keyboard starts at ${top})`);
      else if (field.y2 > button.y1 + 2 && field.y1 < button.y2) faults.push('Check covers the field');
    }
    return faults;
  }

  /** Its upper part: on a low phone Check can cover the lower one (KNOWN in check.mjs), and the tap would answer. */
  tapField(n) {
    return this.d.tapNode({ ...n, y2: n.y1 + (n.y2 - n.y1) / 2 });
  }

  async tapCheck() {
    if (await this.find({ id: CHECK }, 2500)) await this.tap({ id: CHECK });
    else if (await this.d.keyboardTop()) await this.d.sh('input keyevent 66');
    else throw new Error('no Check on the screen');
    await sleep(900);
  }

  /** Answers the word card on the screen, right after "Check" with "again" or whatever the first grade is. */
  async gradeWord() {
    await this.tapCheck();
    const next = await this.find({ id: /^(pcic-grade-again|learn-docked-action)$/ }, 10_000);
    if (!next) throw new Error('no result after Check on a word card');
    await this.d.tapNode(next);
    await sleep(900);
  }

  /** What the learner has: it must be the same after an update. */
  async progress() {
    const rows = {};
    for (const [name, query] of Object.entries({
      language: 'select source, target from onboarding',
      level: 'select pair, pcic_level from learn_settings order by pair',
      words: 'select item_id, state, reps, lapses, due, introduced_at from pcic_cards order by item_id',
      streak: 'select current_count, longest_count from streak',
      points: 'select date, xp_tenths from daily_xp order by date',
      look: 'select skin, theme_mode from user_meta',
    })) rows[name] = await this.d.sql(query);
    return rows;
  }

  /** A right answer to the story line on the screen, without accents (adb cannot send them; the story does not ask for them). */
  static storyAnswer(nodes) {
    const lines = nodes.filter((n) => /^speech-line-\d+$/.test(n.id));
    const last = lines[lines.length - 1]?.text;
    for (const story of STORIES) for (const turn of story.turns) {
      if (!last?.endsWith(turn[story.target])) continue; // the answer to the line before stands in front of it
      const say = turn.branches.find((b) => !b.back)?.say[0][story.target];
      return say?.replace(/\([^)]*\)/g, '').replace(/_+/g, 'Ana').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w ]/g, ' ').replace(/\s+/g, ' ').trim() ?? null;
    }
    return null;
  }
}
