import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '../../../..');
const JSON_IMPORT = /(from\s+['"][^'"]+\.json['"]|require\(\s*['"][^'"]+\.json['"]\s*\)|import\(\s*['"][^'"]+\.json['"]\s*\))/;
// a type import is erased at build time, everything else would load the native module with the file
const TOP_LEVEL_NOTIFICATIONS = /^import\s+(?!type\s)[^;]*['"]expo-notifications['"]/m;

function files(dir: string, match: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') out.push(...files(p, match)); } else if (match(e.name)) out.push(p);
  }
  return out;
}

it('the chat code imports no .json and loads expo-notifications only inside a function', () => {
  const all = [
    ...files(path.join(root, 'lib/speech/chat'), (n) => /\.tsx?$/.test(n)),
    ...files(path.join(root, 'components/speech'), (n) => /^MariaChat.*\.tsx?$/.test(n)),
  ];
  for (const f of all) {
    const text = fs.readFileSync(f, 'utf8');
    expect({ f, json: JSON_IMPORT.test(text), top: TOP_LEVEL_NOTIFICATIONS.test(text) }).toEqual({ f, json: false, top: false });
  }
});
