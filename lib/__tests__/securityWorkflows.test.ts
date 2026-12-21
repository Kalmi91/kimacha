import * as fs from 'fs';
import * as path from 'path';
const { load: parse } = require('js-yaml') as { load: (s: string) => unknown };

const root = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const load = (rel: string) => parse(read(rel)) as any;

const codeql = load('.github/workflows/codeql.yml');
const secret = load('.github/workflows/secret-scan.yml');
const secretText = read('.github/workflows/secret-scan.yml');

describe('codeql workflow', () => {
  it('runs on push to main, every pull request and one weekly schedule', () => {
    expect(codeql.on.push.branches).toEqual(['main']);
    expect(codeql.on).toHaveProperty('pull_request');
    expect(codeql.on.schedule).toHaveLength(1);
    // minute hour day-of-month month day-of-week: weekly means a fixed weekday and every week
    const [, , dom, month, dow] = codeql.on.schedule[0].cron.split(' ');
    expect([dom, month]).toEqual(['*', '*']);
    expect(dow).toMatch(/^[0-6]$/);
    // daytime in Mexico City (UTC-6), never overnight
    const hour = Number(codeql.on.schedule[0].cron.split(' ')[1]);
    expect(hour).toBeGreaterThanOrEqual(12);
    expect(hour).toBeLessThanOrEqual(23);
  });

  it('scans javascript-typescript with least privilege', () => {
    expect(codeql.permissions).toEqual({ contents: 'read' });
    const job = codeql.jobs.analyze;
    expect(job.permissions['security-events']).toBe('write');
    const init = job.steps.find((s: any) => String(s.uses).includes('codeql-action/init'));
    expect(init.with.languages).toBe('javascript-typescript');
  });
});

describe('secret-scan workflow', () => {
  it('runs on push to main and every pull request, with no schedule', () => {
    expect(secret.on.push.branches).toEqual(['main']);
    expect(secret.on).toHaveProperty('pull_request');
    expect(secret.on).not.toHaveProperty('schedule');
    expect(secret.permissions).toEqual({ contents: 'read' });
  });

  it('never cancels a push scan, so no pushed commit range is skipped', () => {
    expect(secret.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
    // one group per pushed commit: a shared group would drop a pending push run
    expect(secret.concurrency.group).toContain("github.event_name == 'pull_request' && github.ref || github.sha");
  });

  it('runs gitleaks with --redact on every scan and not the paid action', () => {
    expect(secretText).not.toMatch(/uses:\s*gitleaks\/gitleaks-action/);
    const scans = secretText.split('\n').filter((l) => /gitleaks git /.test(l));
    expect(scans.length).toBeGreaterThanOrEqual(3);
    scans.forEach((l) => expect(l).toContain('--redact'));
  });

  it('verifies the download checksum and falls back to a full scan', () => {
    expect(secretText).toContain('sha256sum -c');
    expect(secretText).toContain('0000000000000000000000000000000000000000');
    expect(secretText).toContain('git cat-file -e "$BEFORE^{commit}"');
  });

  it('has a gitleaks config that extends the defaults', () => {
    expect(read('.gitleaks.toml')).toMatch(/useDefault\s*=\s*true/);
  });
});

describe('all workflow actions', () => {
  it.each(['codeql.yml', 'secret-scan.yml'])('%s pins every action by a 40-char SHA', (file) => {
    const wf = load(`.github/workflows/${file}`);
    const uses: string[] = Object.values<any>(wf.jobs).flatMap((j) =>
      j.steps.filter((s: any) => s.uses).map((s: any) => s.uses as string),
    );
    expect(uses.length).toBeGreaterThan(0);
    uses.forEach((u) => expect(u).toMatch(/@[0-9a-f]{40}$/));
  });
});
