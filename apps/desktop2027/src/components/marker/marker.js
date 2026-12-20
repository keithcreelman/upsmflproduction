// Markers: Live, On the clock, Open, Deadline today (NA4, NA16, NA17). Only for conditions that are happening now: none is
// permanent, none comes from a rehearsal (XA-21), none is ever counted as an action, several can show at once.
// Props: Marker({ kind: 'live'|'otc'|'open'|'dl', text?, label?, onSurface? })     States: one per kind.
// Default colors are for the dark header. On a page card, pass onSurface so Open and Deadline today use the on-surface colors (contrast).
import { h } from '../../lib/dom.js';

export const MARKERS = Object.freeze({ live: 'Live', otc: 'On the clock', open: 'Open', dl: 'Deadline today' });
export function Marker({ kind, text, label, onSurface = false }) {
  if (!MARKERS[kind]) throw new Error(`Marker: unknown kind ${kind}`);
  return h('span', { class: `mk mk-${kind}${onSurface ? ' on-surface' : ''}`, 'aria-label': label || null }, ' ', text || MARKERS[kind]);
}
/** The spoken name of a destination that carries markers: "Market, Deadline today". */
export const destinationLabel = (name, kinds) => (kinds && kinds.length ? `${name}, ${kinds.map((k) => MARKERS[k]).join(', ')}` : name);
