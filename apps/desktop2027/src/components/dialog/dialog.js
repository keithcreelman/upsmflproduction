// Dialog (modal). Focus moves in, stays in, and RETURNS to the control that opened it (T-A4, G2-10). Escape closes unless busy.
// The page behind is inert, so a screen reader cannot wander out. A dialog never carries the only copy of an outcome.
// openDialog({ title, body: Node|Node[], actions:[{label, variant, onClick(api), keepOpen?}], size:'small'|'large', initial?: selector, onClose? })
//   -> { close(reason), setBusy(bool), dialog, layer }
import { h, uid, focusables, $ } from '../../lib/dom.js';
import { announce } from '../../core/announcer.js';
import { measured } from '../header/measured.js';

const stack = [];
// The test ribbon stays on top of everything on purpose, and it is one to five lines deep. Every window's layer starts where the ribbon really ends, so no
// window can sit or scroll under it. Measured again whenever the ribbon or the browser window changes.
let ribbon = null;
const below = () => { const strip = $('.utier'); measured('dialogs', strip ? { '.udlg-layer': { top: Math.ceil(strip.getBoundingClientRect().height) } } : {}); };
function clearOfRibbon() {
  const host = $('#ups-ribbon'); below(); if (!host || ribbon === host) return; ribbon = host;
  const size = new ResizeObserver(below), watch = () => { size.disconnect(); const strip = $('.utier', host); if (strip) size.observe(strip); below(); };
  watch(); new MutationObserver(watch).observe(host, { childList: true });
}
export const dialogsOpen = () => stack.length;
let waiting = null;
const settle = () => setTimeout(() => { if (stack.length || !waiting) return; const fn = waiting; waiting = null; fn(); });   // one window often opens the next, so look again after it had its chance
/** Runs fn once no window is open: now, or after the last one closes. Only the newest fn is kept. */
export function whenDialogsClose(fn) { if (stack.length) waiting = fn; else fn(); }
export function openDialog({ title, body, actions = [], size = 'small', initial, onClose, returnFocus }) {
  const opener = returnFocus || document.activeElement;
  const titleId = uid('dlg-t');
  const app = document.getElementById('ups-app');
  const dlg = h('div', { class: `udlg${size === 'large' ? ' lg' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
    h('div', { class: 'udlg-h' }, h('h2', { id: titleId }, title)),
    h('div', { class: 'udlg-b' }, body),
    actions.length ? h('div', { class: 'udlg-f' }) : null);
  const layer = h('div', { class: 'udlg-layer' }, h('div', { class: 'uscrim' }, dlg));
  const api = {
    dialog: dlg, layer, busy: false,
    setBusy(b) { api.busy = b; dlg.dataset.busy = b ? '1' : '0'; },
    close(reason = 'close') {
      if (!layer.isConnected) return;
      layer.remove();
      document.removeEventListener('keydown', onEsc, true);
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      if (!stack.length && app) app.removeAttribute('inert');
      if (onClose) onClose(reason);
      if (opener && opener.isConnected && opener.focus) opener.focus();
      if (!stack.length) settle();
    },
  };
  const foot = $('.udlg-f', dlg);
  for (const a of actions) foot.append(h('button', { type: 'button', class: `ubtn${a.variant ? ' ' + a.variant : ''}`, disabled: a.disabled ? true : null, on: { click: () => { a.onClick && a.onClick(api); if (!a.keepOpen) api.close(a.reason || 'action'); } } }, a.label));
  // Escape is handled at the document, so it works even before focus has moved into the dialog; only the top dialog reacts.
  const onEsc = (e) => {
    if (e.key !== 'Escape' || stack[stack.length - 1] !== api) return;
    e.stopPropagation();
    if (api.busy) { announce('dialog-busy:' + titleId, 'Please wait: the request is in progress.'); return; }
    api.close('escape');
  };
  document.addEventListener('keydown', onEsc, true);
  layer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = focusables(dlg);
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  clearOfRibbon(); document.body.append(layer);
  if (app) app.setAttribute('inert', '');
  stack.push(api);
  const target = (initial && $(initial, dlg)) || focusables(dlg)[0] || dlg;
  target.focus();
  return api;
}
