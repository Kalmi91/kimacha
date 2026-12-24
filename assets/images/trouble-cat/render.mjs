// Cuts cat.svg into tintable WebP layers: one picture per moving part and color role, white on transparent, at 3x.
// Writes the pictures next to this file and components/listening/troubleCatLayers.ts. Needs Playwright (not a dependency
// of the app): NODE_PATH=$(npm root -g) node assets/images/trouble-cat/render.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_TS = path.join(HERE, '../../../components/listening/troubleCatLayers.ts');
const SIZE = { width: 168, height: 140 };
const DENSITY = 3;

// Bottom to top. The first role also fills the ground under the others, so no seam shows when a phone scales the layers.
const ROLES = ['fur', 'patch', 'second', 'tint', 'shade', 'spark', 'white', 'ink', 'line'];
const CLASSES = { line: { stroke: ['line', 'thin', 'cable'], fill: ['lineF'] }, second: { stroke: ['core'], fill: ['second'] } };

/** Runs in the page: the layers of one part, by what each role really covers on top. */
async function layersOf({ svg, roles, classes, width, height, density }) {
  const canvas = document.createElement('canvas');
  const paint = async (role) => {
    const rules = roles.map((r) => {
      const { stroke = [], fill = [r] } = classes[r] ?? {};
      const color = r === role ? '#fff' : '#000';
      return [...stroke.map((c) => `.${c}{stroke:${color} !important}`), ...fill.map((c) => `.${c}{fill:${color} !important}`)].join('');
    });
    const image = new Image();
    image.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('</style>', `${rules.join('')}</style>`).replace('<svg ', `<svg width="${width}" height="${height}" `));
    await image.decode();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    return Float32Array.from({ length: width * height }, (_, i) => (data[i * 4] / 255) * (data[i * 4 + 3] / 255));
  };
  const cover = [];
  for (const role of roles) {
    const seen = await paint(role);
    if (seen.some((v) => v > 0.02)) cover.push({ role, seen });
  }
  // One box for every layer of the part, on whole points: the layers cannot drift apart by a pixel.
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  cover.forEach(({ seen }) => seen.forEach((v, i) => {
    if (v < 0.01) return;
    x0 = Math.min(x0, i % width); x1 = Math.max(x1, i % width);
    y0 = Math.min(y0, Math.floor(i / width)); y1 = Math.max(y1, Math.floor(i / width));
  }));
  const box = { left: Math.floor(x0 / density), top: Math.floor(y0 / density) };
  box.width = Math.ceil((x1 + 1) / density) - box.left;
  box.height = Math.ceil((y1 + 1) / density) - box.top;
  const above = new Float32Array(width * height);
  const layers = [];
  for (let n = cover.length - 1; n >= 0; n--) {
    const { role, seen } = cover[n];
    canvas.width = box.width * density;
    canvas.height = box.height * density;
    const ctx = canvas.getContext('2d');
    const out = ctx.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y + box.top * density) * width + x + box.left * density;
        const left = 1 - above[i];
        const alpha = left < 0.02 ? (n === 0 ? 1 : 0) : seen[i] < 0.012 ? 0 : Math.min(1, seen[i] / left);
        const o = (y * canvas.width + x) * 4;
        out.data[o] = out.data[o + 1] = out.data[o + 2] = 255;
        out.data[o + 3] = Math.round(alpha * 255);
      }
    }
    seen.forEach((v, i) => { above[i] += v; });
    ctx.putImageData(out, 0, 0);
    layers.unshift({ role, webp: canvas.toDataURL('image/webp', 1).split(',')[1] });
  }
  return { box, layers };
}

const source = fs.readFileSync(path.join(HERE, 'cat.svg'), 'utf8');
const parts = [...source.matchAll(/^ {2}<g id="(\w+)">[\s\S]*?^ {2}<\/g>/gm)];
const head = source.slice(0, parts[0].index);
fs.readdirSync(HERE).filter((f) => f.endsWith('.webp')).forEach((f) => fs.unlinkSync(path.join(HERE, f)));

const browser = await chromium.launch();
const page = await browser.newPage();
let bytes = 0;
const rows = [];
for (const [body, id] of parts) {
  const { box, layers } = await page.evaluate(layersOf, {
    svg: `${head}${body}</svg>`, roles: ROLES, classes: CLASSES, width: SIZE.width * DENSITY, height: SIZE.height * DENSITY, density: DENSITY,
  });
  rows.push(`  ${id}: {`, `    box: { left: ${box.left}, top: ${box.top}, width: ${box.width}, height: ${box.height} },`, '    layers: [');
  for (const { role, webp } of layers) {
    const file = `${id}-${role}.webp`;
    const data = Buffer.from(webp, 'base64');
    bytes += data.length;
    fs.writeFileSync(path.join(HERE, file), data);
    rows.push(`      { role: '${role}', source: require('../../assets/images/trouble-cat/${file}') },`);
  }
  rows.push('    ],', '  },');
}
await browser.close();
fs.writeFileSync(OUT_TS, `// Generated by assets/images/trouble-cat/render.mjs from cat.svg. Do not edit.
import type { ImageSourcePropType } from 'react-native';

export type CatRole = ${ROLES.map((r) => `'${r}'`).join(' | ')};
type CatPart = { box: { left: number; top: number; width: number; height: number }; layers: { role: CatRole; source: ImageSourcePropType }[] };

export const CAT_SIZE = { width: ${SIZE.width}, height: ${SIZE.height} };

export const CAT_PARTS = {
${rows.join('\n')}
} satisfies Record<string, CatPart>;
`);
console.log(`${parts.length} parts, ${(bytes / 1024).toFixed(1)} KB`);
