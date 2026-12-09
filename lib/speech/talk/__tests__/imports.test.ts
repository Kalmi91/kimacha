import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '../../../..');
const JSON_IMPORT = /(from\s+['"][^'"]+\.json['"]|require\(\s*['"][^'"]+\.json['"]\s*\)|import\(\s*['"][^'"]+\.json['"]\s*\))/;

function files(dir: string, match: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') out.push(...files(p, match)); } else if (match(e.name)) out.push(p);
  }
  return out;
}

describe('no json import in the talk code (R22)', () => {
  it('lib/speech/talk and components/speech/SpeechTalk* import no .json file', () => {
    const all = [
      ...files(path.join(root, 'lib/speech/talk'), (n) => /\.tsx?$/.test(n)),
      ...files(path.join(root, 'components/speech'), (n) => /^SpeechTalk.*\.tsx?$/.test(n)),
    ];
    for (const f of all) expect({ f, hit: JSON_IMPORT.test(fs.readFileSync(f, 'utf8')) }).toEqual({ f, hit: false });
  });
});
