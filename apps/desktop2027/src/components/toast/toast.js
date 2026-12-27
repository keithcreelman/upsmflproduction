// Toasts (validation fixes F19, G2-10). A toast is a convenience, NEVER the only carrier of a message:
//  - it has no live role of its own, so it is not announced a second time (the outcome is announced once, by announce());
//  - every toast is also written to the page's list of notices (reachable from the footer), so a person who missed it can read it;
//  - it stays while the pointer is over it or focus is inside it, and restarts its timer when both have left;
//  - Close returns focus to the control that opened it.
// toast({ title, body?, kind?: 'info'|'ok'|'warn'|'err' })
import { h, $ } from '../../lib/dom.js';

export const TOAST_MS = 7000;
const messages = [];
const listeners = new Set();
export const getMessages = () => messages.slice();
export const onMessages = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** Cleared when the person changes, so nobody reads what the last one was told. */
export function resetMessages() { messages.length = 0; $('#ups-toasts')?.replaceChildren(); listeners.forEach((fn) => fn(0)); }
let lastTrigger = null;
export function installToastHost(root = document.body) {
  const host = h('div', { class: 'utoasts', id: 'ups-toasts', role: 'region', 'aria-label': 'Notifications' });   // a landmark, NOT a live region, on purpose
  root.append(host);
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('a,button'); if (b && !b.closest('.utoast')) lastTrigger = b; }, true);
  return host;
}
export function toast({ title, body = '', kind = 'info' }) {
  const host = $('#ups-toasts');
  messages.push({ title, body, kind, n: messages.length + 1 });
  listeners.forEach((fn) => fn(messages.length));
  if (!host) return null;
  const el = h('div', { class: `utoast ${kind}` }, h('span', { class: 't' }, title), h('span', null, body), h('span', { class: 'r' }, h('button', { type: 'button', class: 'ubtn sm' }, 'Close')));
  let timer = null;
  const gone = () => { clearTimeout(timer); el.remove(); };
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (el.matches(':hover') || el.contains(document.activeElement)) return arm(); gone(); }, TOAST_MS); };
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', arm);
  el.addEventListener('focusin', () => clearTimeout(timer));
  el.addEventListener('focusout', () => setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) arm(); }, 0));
  $('button', el).addEventListener('click', () => { const had = el.contains(document.activeElement); gone(); if (had && lastTrigger && lastTrigger.isConnected) lastTrigger.focus(); });
  host.append(el); arm();
  return el;
}
