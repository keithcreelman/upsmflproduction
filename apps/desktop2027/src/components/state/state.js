// State patterns (GC-4, NA12, XA-19): loading, empty, stale, unavailable, error, success. An unavailable or stale source is never
// shown as complete or clear. Text is always present; the border style is the second cue.
// StatePanel({ kind, title, body?, action?: Node, stamp?: Node })
import { h } from '../../lib/dom.js';

export const STATE_KINDS = Object.freeze(['loading', 'empty', 'stale', 'unavailable', 'error', 'success']);
export function StatePanel({ kind, title, body, action, stamp }) {
  if (!STATE_KINDS.includes(kind)) throw new Error(`StatePanel: unknown kind ${kind}`);
  const role = kind === 'error' ? 'alert' : null;   // an error is the one state that interrupts; the rest are read in place
  return h('div', { class: `msg ${kind}`, role, 'aria-busy': kind === 'loading' ? 'true' : null },
    h('div', { class: 'msg-body' }, h('div', { class: 'msg-title' }, title), body ? h('div', { class: 'muted' }, body) : null, stamp || null),
    action || null);
}
