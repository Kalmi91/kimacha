// Chrome's "Chrome notifications make things easier" modal appears after the first run and covers the page.
// Pure helper: finds the declining button ("No thanks", never "Continue") in a uiautomator XML dump.

const NODE = /<node\b[^>]*>/g;
const attr = (node, name) => node.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null;

export function findNotificationPromoDecline(xml) {
  const nodes = String(xml).match(NODE) ?? [];
  const promo = nodes.some((n) => /notifications make things easier/i.test(attr(n, 'text') ?? ''));
  if (!promo) return null;
  for (const n of nodes) {
    if ((attr(n, 'text') ?? '').trim().toLowerCase() !== 'no thanks') continue;
    const b = (attr(n, 'bounds') ?? '').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    return { x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) };
  }
  return null;
}
