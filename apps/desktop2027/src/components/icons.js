// Icons: ONE module. Today's approved set is text glyphs (→ ↗ ✓ ▲ ▼ ▾ ⌕), which Barlow lacks, so the device draws them (DEC-1 pending).
// The proposed set (DEC-1 option B) is eight drawn symbols in an inline SVG sprite. It is built here but OFF: one constant switches it.
// No other module writes a glyph or an SVG icon. Meaning always stays in text; icons are decorative (aria-hidden), except the
// external-link mark, whose spoken form is supplied by the caller (XA-3, DEC-1 accessibility notes).
import { h } from '../lib/dom.js';

/** 'glyph' = current approved set (default). 'svg' = DEC-1 option B, not approved. Change this one line to switch. */
export const ICON_SET = 'glyph';
export const ICON_NAMES = Object.freeze(['arrow-right', 'external', 'check', 'chevron-down', 'sort-asc', 'sort-desc', 'search']);
export const GLYPHS = Object.freeze({ 'arrow-right': '→', external: '↗', check: '✓', 'chevron-down': '▾', 'sort-asc': '▲', 'sort-desc': '▼', search: '⌕' });
const SVG_NS = 'http://www.w3.org/2000/svg';
// Geometry from the DEC-1 preview (16 x 16 grid, 1.5 stroke, square caps, miter joins; the sort triangles are filled).
const PATHS = Object.freeze({
  'arrow-right': '<path d="M2.5 8h11M9 3.5 13.5 8 9 12.5"/>',
  external: '<path d="M4 12 12 4M5.5 4H12v6.5"/>',
  check: '<path d="m3 8.5 3.5 3.5L13 4.5"/>',
  'chevron-down': '<path d="m3.5 6 4.5 4.5L12.5 6"/>',
  'sort-asc': '<path fill="currentColor" stroke="none" d="M8 4.5 12.5 11.5h-9z"/>',
  'sort-desc': '<path fill="currentColor" stroke="none" d="M8 11.5 3.5 4.5h9z"/>',
  search: '<circle cx="7" cy="7" r="4.25"/><path d="m10.3 10.3 3.2 3.2"/>',
});
/** The character for a name in the glyph set; used where text (not a node) is needed, for example in a button label string. */
export const glyph = (name) => GLYPHS[name];
export function icon(name, set = ICON_SET) {
  if (!GLYPHS[name]) throw new Error(`icon: unknown name ${name}`);
  if (set === 'svg') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('class', 'uicon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.innerHTML = PATHS[name];   // constant strings above; no data reaches this
    return svg;
  }
  return h('span', { class: 'uicon-glyph', 'aria-hidden': 'true' }, GLYPHS[name]);
}
/** "Open Front Office →": an internal go-link label ends in the arrow (XA-3). */
export const goLabel = (text) => [text, ' ', icon('arrow-right')];
