// Date and time stamps (XA-4, XA-8, DD-17). All text comes from the formatting library; a time is never invented.
// Props: Stamp({ kind: 'updated'|'asOf', when, source?, timeRecorded? })     States: normal | time not recorded | missing date (Not available)
import { h } from '../../lib/dom.js';
import { updatedStamp, asOfStamp } from '../../format/index.js';

export function stampText({ kind = 'updated', when, source, timeRecorded }) {
  const opts = timeRecorded === false ? { timeRecorded: false } : undefined;
  return kind === 'asOf' ? asOfStamp(when, source, opts) : updatedStamp(when, source, opts);
}
export const Stamp = (p) => h('span', { class: 'stamp' }, stampText(p));
