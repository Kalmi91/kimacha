#!/usr/bin/env node
// The installed app on an Android emulator with the three-button bar (.github/workflows/emulator.yml), for the faults that neither
// jest nor the browser can see: a release build that does not start, an update that loses progress, the phone's own keyboard, the
// system bar. A fault that was fixed once gets its own check here ("guards"), so that it cannot come back unseen.
//
//   node scripts/emulator/check.mjs --run <typing|update|looks> --phone <small|big> [--apps <folder>] [--only <check,check>]
//
// The folder holds what the workflow's "app" jobs built (scripts/emulator/build.mjs): new.apk and js/ (this commit), live.apk (the
// app that is on the phones, scripts/emulator/live-app.json).
//
// What it cannot see: how something sounds, a phone maker's own changes to Android, a full or slow phone, a battery saver, the
// microphone, the live server.
//
// Exit: 0 good, 1 the app has a fault, 2 the check itself could not run. Pictures and the screens' content: emulator-report/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { App } from './app.mjs';
import { CannotRun, Device, sleep, until } from './device.mjs';
import { Report } from './report.mjs';
import { startUpdateServer } from './update-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'emulator-report');
const PHONES = { small: { width: 720, height: 1280, density: 320 }, big: { width: 1080, height: 2400, density: 420 } };

const SITUATION = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/practice/situations.json'), 'utf8'))[0].id;

// Every screen a learner can open by an address. '' = the Words tab.
const SCREENS = ['', 'course', 'sentences', 'practice', 'speak', 'listening', 'stats', 'community', 'exam-tab', 'settings', 'settings-learning', 'settings-voice',
  'settings-data', 'themes', 'theme-mix', 'credits', 'biology', 'missed-words', 'mistakes', 'exam', 'placement', 'mock-exam', 'grammar/presente-regular',
  'grammar/form-check/indefinido-irregular', 'grammar/deck/presente-irregular', 'grammar/big-test', 'grammar/small-test', 'grammar/level-test', 'grammar/random',
  'grammar/exam-round', 'grammar/sounds', 'grammar/tense-drill'];

// Faults of the app that are written down and wait for their fix: { small: [{ check, text: /.../, why }] }. Shown, but they do not turn
// the run red. Take a line out with the fix; never add one for a fault that is new, that one is what the check is for.
const KNOWN = {};

async function typingRun({ d, app, report, apps }) {
  const learn = async (target) => {
    await d.kill();
    await d.sql(`insert into learn_settings (pair, pcic_level) values ('hu-${target}', 'A2') on conflict(pair) do update set pcic_level='A2'; update onboarding set target='${target}'`);
    await app.start();
  };
  await report.check('first-start', 'the app closes at start (#164, #402), a slow first start (#463), first-day screens under the buttons (#495)', async (fault) => {
    await d.install(`${apps}/new.apk`);
    const ms = await app.start();
    console.log(`  first screen after ${ms} ms`);
    if (ms > 45_000) await fault(`the first screen came only after ${ms} ms`);
    await app.onboard({ each: async (step, xml) => { void xml; for (const f of app.faultsOf(await d.screen())) await fault(`${step}: ${f}`); } });
  });

  await report.check('word-cards', 'the keyboard does not come on a new word card, or closes again (#339)', async (fault) => {
    for (let i = 1; i <= 5; i++) {
      for (const f of await app.typing({ auto: true, aside: d.height < 1400 })) await fault(`card ${i}: ${f}`);
      await app.gradeWord();
    }
    const cards = Number(await d.sql('select count(*) from pcic_cards'));
    if (!cards) await fault('no answered word was saved');
  });

  await report.check('keyboard-over-a-minute', 'the "+1 minute" message closes the keyboard (#499)', async (fault) => {
    await app.open('');
    const field = await app.field();
    if (!(await app.keyboard(3000))) await app.tapField(field);
    if (!(await app.keyboard())) return fault('the keyboard did not come');
    // a touch now and then: only an active minute counts
    for (let i = 0; i < 150; i++) {
      if (i % 12 === 0) await app.tapField(field);
      if (!(await d.keyboardTop())) return fault(`the keyboard closed by itself after about ${Math.round(i / 2)} s`);
      await sleep(400);
    }
  });

  await report.check('keyboard-already-open', 'Check stays behind a keyboard that was open already (#534)', async (fault) => {
    for (let i = 1; i <= 2; i++) {
      await app.open('grammar/form-check/indefinido-irregular');
      for (const f of await app.typing()) await fault(`Forms drill, round ${i}: ${f}`);
      await d.open('grammar/deck/presente-irregular');
      await sleep(3000);
      for (const f of await app.typing()) await fault(`table cards over it, round ${i}: ${f}`);
    }
  });

  await report.check('sentences', 'the question is hidden while typing (#558), the growing sentence is empty at A2 (#529), the grade row stays behind the bar after a mistake (#589)', async (fault) => {
    // the sentences are written for some language pairs only (lib/sentenceSet.ts), Spanish from Hungarian is not one: English is
    await learn('en');
    await app.open('sentences');
    if (!(await app.find({ id: 'sentence-modes' }))) await fault('the running sentences are not there');
    for (let i = 1; i <= 3; i++) {
      for (const f of await app.typing()) await fault(`sentence ${i}: ${f}`);
      await app.tapCheck();
      if (!(await app.find({ id: 'sentence-grades' }, 8000))) await fault(`sentence ${i}: no result after Check`);
      await app.tapCheck(); // the same button goes on
      await sleep(1200);
    }
    await learn('es');
  });

  await report.check('first-tap-after-start', 'Check stays behind the keyboard at the first tap in Sentences after a cold start, a race: 4 to 9 of 10 (2027-01-01)', async (fault) => {
    await learn('en');
    for (let i = 1; i <= 8; i++) {
      await d.kill();
      await d.open('sentences');
      if (!(await app.shown())) return fault(`start ${i}: the app showed nothing`);
      for (const f of await app.typing({ hold: 500 })) await fault(`start ${i}: ${f}`);
    }
    // how often Android told a wrong height (lib/keyboardHeight.ts) or nothing (lib/learn/useReaskOnTap.ts): with none the race did not come up in this run
    const early = (await d.sh('logcat -d -b main -s ReactNativeJS:W')).split('\n').filter((l) => l.includes('keyboard: '));
    console.log(`  missing or wrong keyboard events so far: ${early.length}${early.length ? `, the last: ${early.at(-1).replace(/^.*keyboard: /, '')}` : ''}`);
    await learn('es');
  });

  await report.check('story', 'the screen breaks up at the third typed answer of a story (#572)', async (fault) => {
    await app.open('speak');
    await app.tap({ id: /^speech-story-(?!continue|best)/ });
    await app.tap({ id: 'speech-mode-type' });
    await app.tap({ id: 'speech-get-ready' });
    await app.tap({ id: 'speech-start' });
    for (let i = 1; i <= 5; i++) {
      const answer = App.storyAnswer(await app.screen()) ?? 'no se';
      const faults = await app.typing({ text: answer, hold: 1200 });
      for (const f of faults) await fault(`answer ${i}: ${f}`);
      if (!Device.pick(await app.screen(), { id: 'speech-back' }) && d.dpHeight() >= 700) await fault(`answer ${i}: the header is gone while typing`);
      if (faults.length) return;
      await app.tapCheck();
      await sleep(2500);
      if (await app.find({ id: 'speech-skip-link' }, 500)) await app.tap({ id: 'speech-skip-link' });
    }
  });

  await report.check('dictation', 'the typed game of the Practice tab: keyboard, field and Check, three words in a row (#410)', async (fault) => {
    await app.open('practice');
    await app.tapInRow('practice-modes', { id: 'practice-mode-dictation' });
    for (let i = 1; i <= 3; i++) {
      const faults = await app.typing({ hold: 1200 });
      for (const f of faults) await fault(`word ${i}: ${f}`);
      if (faults.length) return;
      await app.tapCheck();
      await app.tap({ id: 'dictation-next' });
      await sleep(900);
    }
  });

  await report.check('feedback', 'the feedback window and its keyboard', async (fault) => {
    await app.open('stats');
    await app.tap({ id: 'feedback-fab' });
    for (const f of await app.typing({ check: false })) await fault(f);
    await d.sh('input keyevent 4');
    await sleep(500);
    await d.sh('input keyevent 4');
  });

  await report.check('screens', 'content under the three buttons (#495), a screen that closes the app (#396)', async (fault) => {
    for (const route of SCREENS) {
      const nodes = await app.open(route, 2500);
      if (Device.pick(nodes, { cls: 'EditText' })) {
        console.log(`  ${route || 'words'} has a field`);
        for (const f of await app.typing({ hold: 1000, aside: route === '' && d.height < 1400 })) await fault(`${route || 'words'}: ${f}`);
      }
      if (await d.keyboardTop()) await d.sh('input keyevent 4');
      await sleep(400);
      const now = (await d.keyboardTop()) ? nodes : await app.screen();
      for (const f of app.faultsOf(now).slice(0, 3)) await fault(`${route || 'words'}: ${f}`);
      const crash = await d.crash();
      if (crash) return fault(`${route || 'words'} closed the app`);
      if (process.env.PICTURES) await report.picture(`screen-${route || 'words'}`);
      if (now.some((n) => n.id === 'app-trouble')) await app.restart(); // else every screen after it looks broken too
    }
  });

  await report.check('large-text', 'at text size 1.3 the field or Check goes behind the keyboard (#410, #534)', async (fault) => {
    await d.sh('settings put system font_scale 1.3');
    try {
      await app.restart();
      await app.open('');
      for (const f of await app.typing({ aside: true })) await fault(`word card: ${f}`);
      await app.open('grammar/form-check/indefinido-irregular');
      for (const f of await app.typing()) await fault(`Forms drill: ${f}`);
      await learn('en');
      await app.open('sentences');
      for (const f of await app.typing()) await fault(`sentence: ${f}`);
      await learn('es');
    } finally {
      await d.sh('settings put system font_scale 1.0');
    }
  });

  await report.check('situations', 'the field of Situations stands behind Check on a low phone', async (fault) => {
    // straight to its third step, where a line can be typed: lib/practice/situations.ts, SituationState
    const state = JSON.stringify({ v: 1, id: SITUATION, seed: 11, words: [], step: 'say', index: 0, wrong: 0, done: false, scores: { fill: 0, build: 0, say: 0, questions: 0 } }).replace(/"/g, '\\"');
    // it opens to a learner who knows its words: all of A1 learned
    const words = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/words-open/a1.json'), 'utf8')).map((w) => w.order);
    await d.kill();
    await d.sql(`insert or ignore into pcic_cards (pair, item_id, state, reps, interval, due) select 'hu-es', 'o' || value, 'review', 1, 30, '9999-12-31' from json_each('[${words}]')`);
    await d.sql(`insert or replace into game_progress (pair, game_id, item_id, state, data_json) values ('hu-es', 'app-resume', 'situations', 'saved', '${state}')`);
    await app.start();
    await app.open('practice');
    await app.tapInRow('practice-modes', { id: 'practice-mode-situations' });
    // a phone without speech recognition shows the field at once, the others the microphone and a link to the field
    const way = await app.findBelow({ id: /^situations-type(-input)?$/ });
    if (!way) return fault('the third step of Situations did not open');
    if (way.id === 'situations-type') await app.tap({ id: 'situations-type' });
    for (const f of await app.typing()) await fault(f);
    await app.tapInRow('practice-modes', { id: 'practice-mode-dictation' });
  });

  await report.check('cold-start', 'progress is gone, or the app does not start a second time', async (fault) => {
    await app.open('');
    const before = await app.progress();
    const ms = await app.restart();
    console.log(`  first screen after ${ms} ms`);
    await sleep(3000);
    await same(before, await app.progress(), fault, 'after closing and starting again');
  });
}

async function same(before, after, fault, when) {
  if (!before.words || !before.language) await fault(`there was no progress to compare ${when}`);
  for (const [name, value] of Object.entries(before)) if (after[name] !== value) await fault(`${name} changed ${when}: was\n${value.slice(0, 300)}\nis\n${after[name].slice(0, 300)}`);
}

async function updateRun({ d, app, report, apps }) {
  const server = await startUpdateServer(ROOT);
  // A small update: loaded in the background, runs from the next start.
  const smallUpdate = async (apk, fault) => {
    const before = await app.progress();
    const { id, files } = server.offerJs(`${apps}/js`, `${apps}/${apk}`);
    console.log(`  offered ${id}, ${files} files`);
    server.asked.length = 0;
    await app.restart();
    // files the phone has already (the same code came with an earlier update) are not asked for again
    const loaded = await until(() => server.idleSince() > 10_000 && server.asked.length > 0, 3 * 60_000, 1000);
    if (!loaded) return fault('the app did not look for the small update, or did not finish loading it, in 3 minutes');
    server.asked.length = 0;
    await app.restart();
    const runs = await until(() => server.asked.some((r) => r.running === id), 60_000, 1000);
    if (!runs) await fault(`the next start does not run the update (it says ${server.asked.map((r) => r.running).filter(Boolean).join(', ') || 'nothing'})`);
    await same(before, await app.progress(), fault, 'with the small update');
    for (const f of app.faultsOf(await app.screen())) await fault(f);
    for (const f of await app.typing()) await fault(`after the update: ${f}`);
    return undefined;
  };

  await report.check('live-app', 'the app that is on the phones now: its first start, some words learned', async () => {
    await d.install(`${apps}/live.apk`);
    await app.start();
    await app.onboard();
    for (let i = 0; i < 3; i++) {
      await d.type('xyz');
      await app.gradeWord();
    }
  });

  if (fs.existsSync(`${apps}/native-same`)) {
    await report.check('small-update', 'a small update that does not come, does not run or loses progress (#566)', (fault) => smallUpdate('live.apk', fault));
    server.clear();
  } else report.leftOut('small-update', 'the native part differs from the app on the phones, so this commit cannot go out as a small update (npm run apk:check says what differs)');

  await report.check('app-update', 'a new APK from inside the app: it does not install over the old one, or loses progress (#460, #463)', async (fault) => {
    await d.sh('appops set com.kimachaapp.kimacha.app REQUEST_INSTALL_PACKAGES allow');
    const code = server.offerApk(`${apps}/new.apk`);
    const before = await app.progress();
    await app.restart();
    await app.open('');
    if (await d.keyboardTop()) await d.sh('input keyevent 4');
    await app.tap({ id: 'self-update-go' }, 40_000);
    const installed = await until(async () => {
      if ((await d.installedCode()) === code) return true;
      const nodes = await d.screen().catch(() => []);
      const ask = nodes.find((n) => /packageinstaller/.test(n.pkg) && n.clickable && /^(update|install)$/i.test(n.text));
      if (ask) await d.tapNode(ask);
      return false;
    }, 6 * 60_000, 2000);
    if (!installed) return fault('the new app was not installed in 6 minutes');
    server.clear();
    await d.clearLog();
    const ms = await app.restart();
    console.log(`  first screen after ${ms} ms`);
    await same(before, await app.progress(), fault, 'with the new app');
    for (const f of await app.typing()) await fault(`after the update: ${f}`);
    return undefined;
  });

  await report.check('small-update-on-new', 'the update code of this commit (#463)', (fault) => smallUpdate('new.apk', fault));
  await server.close();
}

async function looksRun({ d, app, report, apps }) {
  await d.install(`${apps}/new.apk`);
  await app.start();
  await app.onboard();
  const source = fs.readFileSync(path.join(ROOT, 'constants', 'Skins.ts'), 'utf8');
  const looks = [...new Set([...source.slice(source.indexOf('SKIN_GROUPS')).matchAll(/skins: \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1])))];
  for (const look of looks) {
    await report.check(`look-${look}`, 'a look that closes the app at start (#164)', async (fault) => {
      await d.kill();
      await d.sql(`update user_meta set skin='${look}'`);
      await app.start();
      await sleep(1500);
      const nodes = await app.screen();
      if (await d.keyboardTop()) await d.sh('input keyevent 4');
      for (const f of app.faultsOf(nodes)) await fault(f);
      if (process.env.PICTURES) await report.picture(`look-${look}`);
    });
  }
}

const RUNS = { typing: typingRun, update: updateRun, looks: looksRun };

async function main() {
  const { values } = parseArgs({ options: { run: { type: 'string' }, phone: { type: 'string', default: 'big' }, apps: { type: 'string', default: 'apps' }, only: { type: 'string' } } });
  if (!RUNS[values.run] || !PHONES[values.phone]) throw new CannotRun('usage: check.mjs --run typing|update|looks --phone small|big');
  fs.mkdirSync(OUT, { recursive: true });
  const d = await Device.start({ avd: 'check', port: 5554, ...PHONES[values.phone], outDir: OUT });
  const report = new Report(d, OUT, values.only?.split(','), KNOWN[values.phone]);
  try {
    await RUNS[values.run]({ d, app: new App(d), report, apps: path.resolve(values.apps) });
  } finally {
    fs.writeFileSync(path.join(OUT, 'log.txt'), await d.adb(['logcat', '-d']).catch(String));
    await d.stop();
  }
  return report.finish(`${values.run}, ${values.phone} phone`);
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.log(`THE CHECK COULD NOT RUN: ${e instanceof CannotRun ? e.message : e.stack}`);
    process.exit(2);
  },
);
