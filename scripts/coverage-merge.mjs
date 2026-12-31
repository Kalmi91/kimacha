/**
 * coverage-merge.mjs, one coverage result out of the parallel jest jobs, held to the thresholds of jest.config.js.
 *
 * On main the tests run in parts (`jest --shard=i/n --coverage`). A part sees only its own tests, so jest cannot judge the threshold
 * there; this adds the parts up and judges as jest does: `global` = every file without a threshold of its own, the others file by file.
 *
 *   node scripts/coverage-merge.mjs <dir>     <dir>/**\/coverage-final.json, one per part; writes <dir>/coverage-final.json
 *
 * Exit: 0 enough, 1 under a threshold, 2 the check itself could not run.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { createCoverageMap, createCoverageSummary } = require('istanbul-lib-coverage');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** What is under its threshold, empty = enough. `reports`: the coverage-final.json contents of the parts. */
export function shortfalls(reports, threshold, root = ROOT) {
  const map = createCoverageMap({});
  for (const report of reports) map.merge(report);
  const { global, ...perFile } = threshold;
  const own = new Map(Object.entries(perFile).map(([file, wanted]) => [path.resolve(root, file), { name: file, wanted, seen: false }]));
  const rest = createCoverageSummary();
  const problems = [];
  const judge = (name, summary, wanted) => {
    for (const [metric, min] of Object.entries(wanted)) {
      const { pct } = summary[metric];
      if (!(pct >= min)) problems.push(`${name}: ${metric} ${pct}%, at least ${min}% is needed`);
    }
  };
  for (const file of map.files()) {
    const summary = map.fileCoverageFor(file).toSummary();
    const entry = own.get(path.resolve(root, file));
    if (entry) {
      entry.seen = true;
      judge(entry.name, summary, entry.wanted);
    } else rest.merge(summary);
  }
  for (const { name, seen } of own.values()) if (!seen) problems.push(`${name}: not in the coverage`);
  judge('global', rest, global);
  return { map, global: rest, problems };
}

function main() {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: coverage-merge.mjs <dir>');
  const out = path.join(dir, 'coverage-final.json');
  const files = fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => path.basename(f) === 'coverage-final.json' && f !== out);
  if (files.length === 0) throw new Error(`no coverage-final.json under ${dir}`);
  const { map, global, problems } = shortfalls(files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), require('../jest.config.js').coverageThreshold);
  fs.writeFileSync(out, JSON.stringify(map));
  console.log(`coverage of ${files.length} parts: ${['statements', 'branches', 'functions', 'lines'].map((m) => `${m} ${global[m].pct}%`).join(', ')}`);
  if (problems.length) {
    console.log(problems.join('\n'));
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(`coverage-merge: ${e.message}`);
    process.exit(2);
  }
}
