#!/usr/bin/env node
/**
 * audiobook-parts.mjs, cuts the mp3 files of an audiobook (e.g. from LibriVox) into short parts for the Listening screen and writes
 * them into the catalogue. It uploads nothing. See HELP below (node scripts/audiobook-parts.mjs --help).
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import cutsLib from './lib/audiobookCuts.cjs';

const { parseSilences, cutPoints, slug, byName, partId, partTitle, withBook } = cutsLib;

const HELP = `Cuts an audiobook into short parts for the Listening screen of the app.

  node scripts/audiobook-parts.mjs --in "D:\\Hangoskönyvek\\Don Quijote" --out "D:\\kimacha-books"
       --title "Don Quijote" --author "Miguel de Cervantes" --lang es --level C1
       --reader "..." --source "https://librivox.org/..."

  --in       folder with the book's mp3 files; they are read in the order of their names and never changed
  --out      folder for the result: <out>/<id>/*.mp3 and <out>/catalogue.json (one catalogue for all books);
             <out>/.work is the script's own notebook and does not belong on the internet
  --title --author --lang (es en hu de) --level (A1 A2 B1 B2 C1 C2)      needed
  --reader --source (web page of the recording, https)                   may be left out
  --id       name of the book in the catalogue (default: made of the title)
  --minutes  length of a part (default 5)
  --pause    shortest silence that counts as a pause, seconds (default 0.35)
  --noise    what counts as silence, dB (default -35; a noisy recording needs more, e.g. -28)
  --base-url address of <out> on the internet (default: the parts lie next to the catalogue)

ffmpeg and ffprobe have to be on the PATH.

The cuts are at PAUSES IN THE SPEECH near every 5 minutes, NOT at the scenes of the story: the script does not know what is being
read. A part may end in the middle of a scene. A new mp3 file always starts a new part.

Parts are mono, 64 kbps mp3: about 2.4 MB for 5 minutes, 29 MB for an hour.

It may be stopped and started again: a source file that is done is not cut twice. If you cut a book again with other settings after
people have downloaded it, give it a new --id: the app deletes parts whose size is not the one in the catalogue.`;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

/** Runs a program without a shell, so spaces, accents and & in a path are just letters. Gives back stdout and stderr. */
function run(program, args, cwd) {
  return new Promise((done, reject) => {
    const child = spawn(program, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`${program} was not found: install ffmpeg and put it on the PATH`) : e));
    child.on('close', (code) => {
      const text = { out: Buffer.concat(out).toString('utf8'), err: Buffer.concat(err).toString('utf8') };
      if (code === 0) done(text);
      else reject(new Error(`${program} failed (${code}):\n${text.err.slice(-1500)}`));
    });
  });
}

/** Seconds and the title tag. */
async function probe(file) {
  const { out } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:format_tags=title', '-of', 'json', file]);
  const { format } = JSON.parse(out);
  const duration = Number(format?.duration);
  if (!(duration > 0)) throw new Error(`no sound in ${file}`);
  return { duration, title: String(format.tags?.title ?? '').trim() };
}

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
function writeJson(file, value) {
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(`${file}.tmp`, file);
}

async function cutFile(source, number, bookDir, workDir, options) {
  const { duration, title: tag } = await probe(source);
  const title = tag || basename(source, extname(source)).replace(/_/g, ' ');
  const { err } = await run('ffmpeg', ['-hide_banner', '-nostdin', '-nostats', '-i', source, '-map', '0:a:0', '-af', `silencedetect=noise=${options.noise}dB:d=${options.pause}`, '-f', 'null', '-']);
  const { cuts, forced } = cutPoints(duration, parseSilences(err, duration), options.minutes * 60);
  if (forced > 0) console.warn(`  no pause found for ${forced} cut(s): made at the exact length, maybe inside a word (try --noise -28)`);

  // cut in a folder of its own, in one go; ffmpeg runs inside it, so a % in a folder's name cannot confuse its numbering
  const temp = join(workDir, 'cutting');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  await run(
    'ffmpeg',
    [
      '-hide_banner', '-nostdin', '-nostats', '-v', 'error', '-i', source, '-map', '0:a:0', '-map_metadata', '-1',
      // no bit reservoir: every part can be decoded on its own from its first frame
      '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k', '-reservoir', '0',
      '-f', 'segment', '-segment_format', 'mp3', '-segment_times', cuts.length > 0 ? cuts.map((at) => at.toFixed(3)).join(',') : String(Math.ceil(duration) + 60),
      '-segment_start_number', '1', '%03d.mp3',
    ],
    temp,
  );
  const files = readdirSync(temp).filter((name) => name.endsWith('.mp3')).sort();
  if (files.length !== cuts.length + 1) throw new Error(`${files.length} parts instead of ${cuts.length + 1}`);

  const parts = [];
  for (const [i, name] of files.entries()) {
    const path = join(temp, name);
    const id = partId(number, i + 1);
    parts.push({
      id,
      title: partTitle(title, i + 1, files.length),
      file: `${options.id}/${id}.mp3`,
      bytes: statSync(path).size,
      durationSec: Math.round((await probe(path)).duration * 10) / 10,
      sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
    });
  }
  const before = readdirSync(bookDir).filter((name) => name.startsWith(`${partId(number, 0).slice(0, 4)}`) && name.endsWith('.mp3'));
  for (const name of before) rmSync(join(bookDir, name));
  for (const [i, name] of files.entries()) renameSync(join(temp, name), join(bookDir, `${parts[i].id}.mp3`));
  rmSync(temp, { recursive: true, force: true });
  return { duration, parts };
}

async function main() {
  let values;
  try {
    const text = { type: 'string' };
    ({ values } = parseArgs({
      options: {
        in: text, out: text, title: text, author: text, lang: text, level: text, reader: text, source: text, id: text,
        minutes: { type: 'string', default: '5' }, pause: { type: 'string', default: '0.35' }, noise: { type: 'string', default: '-35' },
        'base-url': text, help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch (e) {
    fail(`${e.message}\n\n${HELP}`);
  }
  if (values.help) {
    console.log(HELP);
    return;
  }
  for (const name of ['in', 'out', 'title', 'author', 'lang', 'level']) if (!values[name]?.trim()) fail(`--${name} is missing\n\n${HELP}`);
  if (!['es', 'en', 'hu', 'de'].includes(values.lang)) fail('--lang is one of es en hu de');
  if (!/^(A1|A2|B1|B2|C1|C2)$/.test(values.level)) fail('--level is one of A1 A2 B1 B2 C1 C2');
  if (values.source && !/^https:\/\/\S+$/.test(values.source)) fail('--source is an https address');
  if (values['base-url'] && !/^https:\/\/\S+$/.test(values['base-url'])) fail('--base-url is an https address');
  const options = { id: values.id ?? slug(values.title), minutes: Number(values.minutes), pause: Number(values.pause), noise: Number(values.noise) };
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(options.id)) fail('--id: small letters a-z, digits and - only');
  if (!(options.minutes >= 0.2 && options.minutes <= 60)) fail('--minutes is between 0.2 and 60');
  if (!(options.pause > 0) || !(options.noise < 0)) fail('--pause is above 0, --noise is below 0');

  const input = resolve(values.in);
  const out = resolve(values.out);
  if (!existsSync(input) || !statSync(input).isDirectory()) fail(`no such folder: ${input}`);
  const sources = readdirSync(input).filter((name) => /\.mp3$/i.test(name) && !name.startsWith('.')).sort(byName);
  if (sources.length === 0) fail(`no mp3 file in ${input}`);
  const bookDir = join(out, options.id);
  if (bookDir === input) fail('--out may not be the folder of the sources');
  const workDir = join(out, '.work');
  mkdirSync(bookDir, { recursive: true });
  mkdirSync(workDir, { recursive: true });

  // what earlier runs have finished, by the number of the source file
  const doneFile = join(workDir, `${options.id}.json`);
  const done = readJson(doneFile) ?? {};
  const parts = [];
  let sourceSeconds = 0;
  for (const [i, name] of sources.entries()) {
    const path = join(input, name);
    const { size, mtimeMs } = statSync(path);
    const stamp = JSON.stringify([name, size, Math.round(mtimeMs), options.minutes, options.pause, options.noise]);
    let entry = done[i + 1];
    const whole = entry?.stamp === stamp && entry.parts.every((part) => existsSync(join(out, part.file)) && statSync(join(out, part.file)).size === part.bytes);
    if (whole) {
      console.log(`${i + 1}/${sources.length} ${name}: done already, ${entry.parts.length} part(s)`);
    } else {
      console.log(`${i + 1}/${sources.length} ${name}`);
      entry = { stamp, ...(await cutFile(path, i + 1, bookDir, workDir, options)) };
      done[i + 1] = entry;
      writeJson(doneFile, done);
      console.log(`  ${entry.parts.length} part(s): ${entry.parts.map((part) => `${Math.floor(part.durationSec / 60)}:${String(Math.floor(part.durationSec % 60)).padStart(2, '0')}`).join(' ')}`);
    }
    sourceSeconds += entry.duration;
    parts.push(...entry.parts);
  }
  // parts of source files that are not there any more
  const wanted = new Set(parts.map((part) => `${part.id}.mp3`));
  for (const name of readdirSync(bookDir)) if (/^\d{3,}-\d{2,}\.mp3$/.test(name) && !wanted.has(name)) rmSync(join(bookDir, name));

  const text = (value) => (value ?? '').trim();
  const book = {
    id: options.id, lang: values.lang, level: values.level, title: text(values.title), author: text(values.author), reader: text(values.reader), source: text(values.source), parts,
  };
  const catalogueFile = join(out, 'catalogue.json');
  writeJson(catalogueFile, withBook(readJson(catalogueFile), book, values['base-url']));

  const seconds = parts.reduce((sum, part) => sum + part.durationSec, 0);
  const bytes = parts.reduce((sum, part) => sum + part.bytes, 0);
  console.log(`\n${options.id}: ${parts.length} parts, ${(seconds / 60).toFixed(1)} min (sources: ${(sourceSeconds / 60).toFixed(1)} min), ${(bytes / 1048576).toFixed(1)} MB`);
  console.log(`Catalogue: ${catalogueFile}`);
}

main().catch((e) => fail(e.message));
