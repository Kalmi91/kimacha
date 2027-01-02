// The picture a learner shares from the web's done screen: Michi, one result, up to three of today's words and the address. Drawn on
// a canvas in the browser, nothing goes to the server. Web only.
import * as Font from 'expo-font';
import { Platform } from 'react-native';

import { FONT_FILES } from '@/constants/Fonts';

export const SHARE_SIZE = 1080;
const MICHI = '/michi-happy.webp';
const BOLD = 'Lexend-SemiBold';
const REGULAR = 'Lexend';
const NIGHT = '#160b33';
const GLOW = '#3a1470';
const PINK = '#ff4fc3';
const CYAN = '#33e6ff';
const LIME = '#d9ff3f';

export type ShareWord = { word: string; translation: string };
export type ShareResult = { headline: string; words: readonly ShareWord[] };

export const shareAvailable = (): boolean => Platform.OS === 'web' && typeof document !== 'undefined';

/** The address in the shared text: it opens the app on this language and counts as `share` (lib/learnLink.ts, lib/cloud/funnel.ts). */
export const shareUrl = (target: string): string => `https://app.kimacha.com/?learn=${target}&src=share`;

/** The lines of a text that fit in `width`, broken at spaces. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && measure(`${last} ${word}`) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The biggest size, from `max` down to `min`, at which the text fits in `width` on at most `rows` lines. */
export function fit(text: string, width: number, rows: number, max: number, min: number, measure: (s: string, size: number) => number): { size: number; lines: string[] } {
  for (let size = max; ; size -= 2) {
    const lines = wrap(text, width, (s) => measure(s, size));
    if (size <= min || (lines.length <= rows && lines.every((l) => measure(l, size) <= width))) return { size, lines };
  }
}

function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`no picture: ${src}`));
    img.src = src;
  });
}

export async function drawShareCard({ headline, words }: ShareResult): Promise<Blob> {
  const [michi] = await Promise.all([loadPicture(MICHI), Font.loadAsync({ [BOLD]: FONT_FILES[BOLD], [REGULAR]: FONT_FILES[REGULAR] })]);
  // a canvas does not wait for a font the page knows but has not fetched yet: it would draw in the browser's default one
  await Promise.all([BOLD, REGULAR].map((font) => document.fonts.load(`40px "${font}"`)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHARE_SIZE;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no canvas');
  const mid = SHARE_SIZE / 2;
  const edge = 80;
  const width = SHARE_SIZE - 2 * edge;
  const measure = (s: string, size: number, font = BOLD) => {
    c.font = `${size}px "${font}", sans-serif`;
    return c.measureText(s).width;
  };

  const sky = c.createRadialGradient(mid, 420, 60, mid, 420, 800);
  sky.addColorStop(0, GLOW);
  sky.addColorStop(1, NIGHT);
  c.fillStyle = sky;
  c.fillRect(0, 0, SHARE_SIZE, SHARE_SIZE);

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const title = fit(headline, width, 2, 84, 48, measure);
  measure('', title.size);
  c.fillStyle = '#ffffff';
  const step = title.size * 1.2;
  const titleMid = 155;
  title.lines.forEach((line, i) => c.fillText(line, mid, titleMid + (i - (title.lines.length - 1) / 2) * step));

  const shown = words.slice(0, 3);
  const michiHeight = shown.length > 0 ? 400 : 620;
  const michiWidth = (michi.width / michi.height) * michiHeight;
  c.drawImage(michi, mid - michiWidth / 2, 270, michiWidth, michiHeight);

  const rowHeight = 78;
  shown.forEach(({ word, translation }, i) => {
    const y = 735 + i * rowHeight;
    const gap = 28;
    let size = 50;
    while (size > 26 && measure(word, size) + gap + measure(translation, size, REGULAR) > width) size -= 2;
    const wordWidth = measure(word, size);
    const left = mid - (wordWidth + gap + measure(translation, size, REGULAR)) / 2;
    c.textAlign = 'left';
    measure('', size);
    c.fillStyle = LIME;
    c.fillText(word, left, y);
    measure('', size, REGULAR);
    c.fillStyle = '#e9ddff';
    c.fillText(translation, left + wordWidth + gap, y);
  });

  c.textAlign = 'center';
  c.fillStyle = PINK;
  c.fillRect(0, SHARE_SIZE - 96, SHARE_SIZE, 6);
  measure('', 46);
  c.fillStyle = CYAN;
  c.fillText('kimacha.com', mid, SHARE_SIZE - 45);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png'));
}

const FILE_NAME = 'kimacha.png';

/** The phone's own share sheet with the picture; where there is none, the picture is saved and the text copied. */
export async function shareCard(blob: Blob, text: string): Promise<'shared' | 'saved'> {
  const file = new File([blob], FILE_NAME, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'shared'; // closed without choosing: nothing more to do
    }
  }
  await navigator.clipboard?.writeText(text).catch(() => {});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
