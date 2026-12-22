// No row may use `baseline` alignment: Yoga then asks each Text for its baseline during layout, and on Android that call
// killed the app (SIGSEGV in UIManager::completeSurface > yogaNodeBaselineCallbackConnector > ParagraphShadowNode::baseline).
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

it('no alignItems or alignSelf is baseline under app/ and components/', () => {
  const hits = ['app', 'components'].flatMap((top) =>
    sources(path.join(ROOT, top)).flatMap((file) =>
      fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          /\balign(Items|Self)\b[^,}]*['"`]baseline['"`]/.test(line)
            ? [`${path.relative(ROOT, file).replace(/\\/g, '/')}:${i + 1}`]
            : [],
        ),
    ),
  );
  expect(hits).toEqual([]);
});
