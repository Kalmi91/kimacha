// A wide window in the three looks: the screen's content stays in its centred column (components/WideColumn.tsx), but the
// scrolling areas reach over the whole content area, so the scroll bar stands at the window's edge and not in the middle
// of it. Thin, in the look's own colour. React Native has no style for this, so it is done on the page's own elements.
type Box = {
  style: Record<string, string> | CSSStyleDeclaration;
  getBoundingClientRect(): { left: number; right: number; width: number };
  clientWidth?: number;
  contains?: (other: never) => boolean;
};
type Padding = { left: number; right: number; margin: number };

const PROPS = ['marginLeft', 'width', 'maxWidth', 'paddingLeft', 'paddingRight', 'alignSelf'] as const;

/** Stretches the scrollers that are as wide as the column to the content area; their content does not move. Returns the undo. */
export function widenScrollers(column: Box, area: Box, scrollers: Box[], read: (el: Box) => Padding = () => ({ left: 0, right: 0, margin: 0 }), zoom = 1): () => void {
  const outer = area.getBoundingClientRect();
  const inner = column.getBoundingClientRect();
  const done: { el: Box; before: string[] }[] = [];
  for (const el of scrollers) {
    const style = el.style as Record<string, string>;
    const at = el.getBoundingClientRect();
    if (at.width < inner.width - 48 * zoom || done.some((d) => d.el.contains?.(el as never))) continue;
    // measured on the window, written inside the zoomed column
    const left = (at.left - outer.left) / zoom;
    const right = (outer.right - at.right) / zoom;
    if (left <= 0 && right <= 0) continue;
    const pad = read(el);
    done.push({ el, before: PROPS.map((p) => style[p] ?? '') });
    Object.assign(style, {
      marginLeft: `${pad.margin - left}px`,
      width: `${outer.width / zoom}px`,
      maxWidth: 'none',
      paddingLeft: `${pad.left + left}px`,
      paddingRight: `${pad.right + right}px`,
      alignSelf: 'flex-start',
    });
  }
  return () => done.forEach(({ el, before }) => PROPS.forEach((p, i) => ((el.style as Record<string, string>)[p] = before[i])));
}

/** Keeps the scrollers of a column wide while the page changes and the window is resized. Web only; returns the stop. */
export function watchScrollers(column: unknown, area: unknown, thumb: string, zoom = 1): () => void {
  const col = column as HTMLElement | null;
  const frame = area as HTMLElement | null;
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || !col?.querySelectorAll || !frame) return () => {};
  const bar = document.createElement('style');
  bar.textContent = `* { scrollbar-width: thin; scrollbar-color: ${thumb} transparent; }`;
  document.head.appendChild(bar);
  let undo = () => {};
  let queued = 0;
  const apply = () => {
    queued = 0;
    undo();
    const scrollers = Array.from(col.querySelectorAll<HTMLElement>('div')).filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY));
    undo = widenScrollers(col, frame, scrollers, (el) => {
      const c = getComputedStyle(el as unknown as Element);
      return { left: parseFloat(c.paddingLeft) || 0, right: parseFloat(c.paddingRight) || 0, margin: parseFloat(c.marginLeft) || 0 };
    }, zoom);
  };
  const later = () => {
    if (!queued) queued = requestAnimationFrame(apply);
  };
  const seen = new MutationObserver(later);
  seen.observe(col, { childList: true, subtree: true });
  window.addEventListener('resize', later);
  later();
  return () => {
    seen.disconnect();
    window.removeEventListener('resize', later);
    cancelAnimationFrame(queued);
    undo();
    bar.remove();
  };
}
