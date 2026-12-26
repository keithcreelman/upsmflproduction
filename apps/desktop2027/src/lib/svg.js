// Small drawings built as nodes: bars, meters and chart parts. Sizes that depend on data go in SVG attributes, so nothing needs an inline style.
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const pct = (n) => `${Math.max(0, Math.min(100, n)).toFixed(2)}%`;
/** One horizontal bar, `share` percent full. Decoration only: the figure is always printed beside it. */
export const Meter = (share, cls = '') => s('svg', { class: `pp-meter ${cls}`.trim(), 'aria-hidden': 'true' }, s('rect', { class: 'c1', width: pct(share), height: '100%' }));
/** One bar cut into parts: [[class, percent]]. */
export function StackBar(parts, cls = '') {
  let x = 0;
  return s('svg', { class: `pp-stack ${cls}`.trim(), 'aria-hidden': 'true' }, parts.map(([c, share]) => { const at = x; x += share; return s('rect', { class: c, x: pct(at), width: pct(Math.min(share, 100 - at)), height: '100%' }); }));
}
/** One upright bar, `share` percent tall. */
export const UprightBar = (share, cls = '') => s('svg', { class: `pp-upright ${cls}`.trim(), 'aria-hidden': 'true' }, s('rect', { class: 'c1', y: pct(100 - share), width: '100%', height: pct(share), rx: 2 }));
