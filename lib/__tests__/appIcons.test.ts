// The app and web icons are plain PNG files that nothing else reads at build-check time, so a wrong one ships
// unnoticed: the themed (monochrome) icon was once almost fully opaque, which Android paints as an empty disc.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const root = path.join(__dirname, '..', '..');

// Just enough PNG for icon files: 8 bits per channel, no interlace; RGB, RGBA, gray+alpha and palette.
// Returns the alpha of every pixel.
function readPng(file: string) {
  const buf = fs.readFileSync(path.join(root, file));
  let width = 0;
  let height = 0;
  let colorType = -1;
  let transparency: Buffer | null = null;
  const data: Buffer[] = [];
  for (let pos = 8; pos < buf.length; ) {
    const length = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      colorType = body[9];
      if (body[8] !== 8 || body[12] !== 0) throw new Error(`${file}: only 8-bit non-interlaced PNG is read`);
    } else if (type === 'tRNS') transparency = body;
    else if (type === 'IDAT') data.push(body);
    pos += 12 + length;
  }
  const channels = ({ 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[colorType];
  if (!channels) throw new Error(`${file}: color type ${colorType} is not read`);
  if (colorType === 2 && transparency) throw new Error(`${file}: an RGB color key is not read`);

  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x;
      const left = x >= channels ? pixels[at - channels] : 0;
      const up = y > 0 ? pixels[at - stride] : 0;
      const upLeft = x >= channels && y > 0 ? pixels[at - stride - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      pixels[at] = (raw[y * (stride + 1) + 1 + x] + predicted) & 0xff;
    }
  }

  const alpha = new Uint8Array(width * height).fill(255);
  for (let i = 0; i < alpha.length; i++) {
    if (colorType === 4 || colorType === 6) alpha[i] = pixels[i * channels + channels - 1];
    else if (colorType === 3 && transparency) alpha[i] = transparency[pixels[i]] ?? 255;
  }
  const corners = [0, width - 1, width * (height - 1), width * height - 1].map((i) => alpha[i]);
  const opaqueShare = alpha.reduce((n, a) => n + (a > 0 ? 1 : 0), 0) / alpha.length;
  const transparentPixels = alpha.reduce((n, a) => n + (a < 255 ? 1 : 0), 0);
  return { width, height, corners, opaqueShare, transparentPixels };
}

describe('app and web icons', () => {
  it('the themed icon is a shape on a transparent ground, not a filled disc', () => {
    const png = readPng('assets/images/android-icon-monochrome.png');
    expect(png.corners).toEqual([0, 0, 0, 0]);
    expect(png.opaqueShare).toBeGreaterThan(0.03);
    expect(png.opaqueShare).toBeLessThan(0.4);
  });

  it('the app icon is a 1024 px square with no transparency', () => {
    const png = readPng('assets/images/icon.png');
    expect([png.width, png.height]).toEqual([1024, 1024]);
    expect(png.transparentPixels).toBe(0);
  });

  it('the adaptive foreground is a large square with transparent corners', () => {
    const png = readPng('assets/images/android-icon-foreground.png');
    expect(png.width).toBeGreaterThanOrEqual(1024);
    expect(png.height).toBe(png.width);
    expect(png.corners).toEqual([0, 0, 0, 0]);
  });

  it('the web favicon is at least 48 px', () => {
    const png = readPng('assets/images/favicon.png');
    expect(png.width).toBeGreaterThanOrEqual(48);
    expect(png.height).toBeGreaterThanOrEqual(48);
  });

  it('the web has a 180 px apple-touch-icon without transparency', () => {
    const png = readPng('public/apple-touch-icon.png');
    expect([png.width, png.height]).toEqual([180, 180]);
    expect(png.transparentPixels).toBe(0);
  });

  it('the web page links the apple-touch-icon', () => {
    const html = fs.readFileSync(path.join(root, 'app/+html.tsx'), 'utf8');
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
  });
});
