// Runs the checks of scripts/emulator/check.mjs one after the other and writes down what each found.
import fs from 'node:fs';
import path from 'node:path';

import { CannotRun, describe, parseDump } from './device.mjs';

export class Report {
  /** `known`: faults that are written down already ({ check, text, why }): shown, but they do not turn the run red. */
  constructor(device, outDir, only, known = []) {
    this.known = known;
    this.only = only;
    this.device = device;
    this.outDir = outDir;
    this.results = [];
    this.skipped = [];
  }

  /** One check. `guards`: the faults it is there for, so nobody takes it for superfluous. A fault does not stop the ones after it. */
  async check(name, guards, fn) {
    if (this.only && !this.only.includes(name)) return;
    const faults = [];
    const known = [];
    const started = Date.now();
    const fault = async (text) => {
      const old = this.known.find((k) => k.check === name && k.text.test(text));
      if (old) {
        known.push(`${text} (${old.why})`);
        console.log(`  known ${name}: ${text}`);
        return;
      }
      faults.push(text);
      console.log(`  FAULT ${name}: ${text}`);
      await this.picture(`${name}-${faults.length}`);
      // the pictures are only in the artifact; the log says in words what was there
      const keys = await this.device.keyboardTop().catch(() => null);
      if (this.device.lastXml) console.log(`::group::the screen then\nkeyboard: ${keys ? `open, starts at ${keys}` : 'closed'}\n${describe(parseDump(this.device.lastXml))}\n::endgroup::`);
    };
    console.log(`> ${name}`);
    try {
      await fn(fault);
    } catch (e) {
      if (e instanceof CannotRun) throw e;
      await fault(String(e.message ?? e).split('\n').slice(0, 4).join('\n'));
    }
    const crash = await this.device.crash();
    if (crash) await fault(`the app crashed:\n${crash}`);
    await this.device.clearLog();
    const seconds = Math.round((Date.now() - started) / 1000);
    this.results.push({ name, guards, seconds, faults, known });
    console.log(`${faults.length ? 'FAIL' : 'ok'}   ${name} (${seconds} s)`);
  }

  /** A check that cannot be done on this commit: no fault, but a green run must not look as if it had been done. */
  leftOut(name, why) {
    this.skipped.push({ name, why });
    console.log(`::warning title=Emulator check::${name} was left out: ${why}`);
  }

  async picture(name) {
    const file = name.replace(/[^\w-]+/g, '_');
    await this.device.shot(file).catch(() => {});
    if (this.device.lastXml) fs.writeFileSync(path.join(this.outDir, `${file}.xml`), this.device.lastXml);
  }

  /** The table for the run's page on GitHub, and the result as the exit code. */
  finish(title) {
    const failed = this.results.filter((r) => r.faults.length);
    const cell = (s) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\n/g, '<br>');
    const lines = [`### ${title}: ${failed.length ? `${failed.length} of ${this.results.length} checks failed` : `all ${this.results.length} checks passed`}${this.skipped.length ? `, ${this.skipped.length} LEFT OUT` : ''}`, '', '| Check | Result | s | Guards against |', '|---|---|---|---|',
      ...this.results.map((r) => `| ${r.name} | ${cell([...(r.faults.length ? r.faults : ['ok']), ...r.known.map((k) => `known: ${k}`)].join('\n'))} | ${r.seconds} | ${cell(r.guards)} |`),
      ...this.skipped.map((r) => `| ${r.name} | LEFT OUT: ${cell(r.why)} | | |`), ''];
    fs.writeFileSync(path.join(this.outDir, 'result.json'), JSON.stringify(this.results, null, 2));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
    console.log(lines.join('\n'));
    return failed.length ? 1 : 0;
  }
}
