// Markers: Live, On the clock, Open, Deadline today (NA4, NA16, NA17). Only for conditions that are happening now: none is
// permanent, none comes from a rehearsal (XA-21), none is ever counted as an action, several can show at once.
// Props: Marker({ kind: 'live'|'otc'|'open'|'dl', text?, label? })     States: one per kind.
import { h } from '../../lib/dom.js';

export const MARKERS = Object.freeze({ live: 'Live', otc: 'On the clock', open: 'Open', dl: 'Deadline today' });
export function Marker({ kind, text, label }) {
  if (!MARKERS[kind]) throw new Error(`Marker: unknown kind ${kind}`);
  return h('span', { class: `mk mk-${kind}`, 'aria-label': label || null }, ' ', text || MARKERS[kind]);
}
/** The spoken name of a destination that carries markers: "Market, Deadline today". */
export const destinationLabel = (name, kinds) => (kinds && kinds.length ? `${name}, ${kinds.map((k) => MARKERS[k]).join(', ')}` : name);
