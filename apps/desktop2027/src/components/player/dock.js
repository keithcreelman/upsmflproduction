// Where Quick look lives: docked on the right of the page, which stays usable beside it. It takes the space the page's table isn't using, can be dragged
// or resized with the arrow keys, and remembers its width in this browser. Below 1100 pixels there is no room for both, so the caller opens it as a window.
import { joinGroups } from '../table/table.js';
import { h, $, $$ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { dialogsOpen } from '../dialog/dialog.js';

const USUAL = 560, MOST = 800, LEAST = 480, PAGE_LEAST = 320, STEP = 40, ROOM_FROM = 1100, SHARE = 0.46, WIDE_SHARE = 0.62;
export const roomForDock = () => innerWidth >= ROOM_FROM && !dialogsOpen() && !!$('#ups-app');
const rules = () => { if (!rules.sheet) { rules.sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, rules.sheet]; } return rules.sheet; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

/**
 * openDock({ root, label, onDraw, onEscape }) -> { node, close(), wide, setWide(on), hiddenColumns }
 *   root: the content node. onDraw(): the page behind was drawn again. mark(): the id of the player shown, for the table row's highlight.
 */
export function openDock({ root, label, onDraw, onEscape, shown }) {
  const main = $('#ups-main'), app = $('#ups-app');
  const grip = h('button', { type: 'button', class: 'pp-grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize Quick look. Use the left and right arrow keys.', 'aria-valuemin': LEAST, 'aria-valuemax': MOST });
  const node = h('aside', { class: 'pp-dock', 'aria-label': label }, grip, root);
  const api = { node, wide: store.get('player.wide', false) === true, hidden: [], onFit: null };
  let width = 0, hiding = '', top = 0;
  const write = () => rules().replaceSync(`:root{--ups-player-panel:${width}px;--ups-player-panel-top:${top}px}${hiding}`);
  const place = () => { const at = Math.round(Math.max(0, ...['#ups-header', '#ups-ribbon'].map((id) => $(id)).filter(Boolean).map((n) => n.getBoundingClientRect().bottom))); if (at !== top) { top = at; write(); } };
  function fit() {
    hiding = ''; width = width || USUAL; write();
    const box = getComputedStyle(main.firstElementChild ?? main), sides = parseFloat(box.paddingLeft) + parseFloat(box.paddingRight), total = innerWidth - sides - 2;
    // each table's columns with their natural widths; the widest table decides
    const tables = $$('table.dt', main).filter((t) => t.offsetParent && $('th[data-fit]', t)).map((t, i) => { t.dataset.fitTable = String(i); return { i, list: $$('thead th[data-column]', t).map((th, at) => ({ key: th.dataset.column, label: (th.querySelector('.dt-two')?.firstChild ?? th).textContent.trim(), may: th.dataset.fit ? Number(th.dataset.fit) : 0, set: th.dataset.set ?? null, at, w: th.getBoundingClientRect().width })) }; });
    const sum = (l) => Math.ceil(l.reduce((a, c) => a + c.w, 0));
    const keep = (l, room) => { const left = l.slice(); while (sum(left) > room) { const c = left.filter((x) => x.may > 0).sort((a, b) => b.may - a.may || b.at - a.at)[0]; if (!c) break; for (const x of c.set ? left.filter((o) => o.set === c.set) : [c]) left.splice(left.indexOf(x), 1); } return left; };
    const need = (part) => Math.max(PAGE_LEAST, ...tables.map((t) => sum(part(t.list)))), least = need((l) => l.filter((c) => !c.may)), saved = store.get('player.width', 0);
    const auto = tables.length ? clamp(total - need((l) => keep(l, total - USUAL)), USUAL, MOST) : clamp(Math.round(innerWidth * SHARE), USUAL, MOST);
    width = Math.round(Math.max(LEAST, Math.min(api.wide ? Math.max(MOST, innerWidth * WIDE_SHARE) : Number.isFinite(saved) && saved > 0 ? saved : auto, total - least)));
    const gone = tables.map((t) => { const left = keep(t.list, total - width); return { t, gone: t.list.filter((c) => !left.includes(c)) }; });
    hiding = gone.flatMap(({ t, gone: g }) => g.map((c) => `#ups-main [data-fit-table="${t.i}"] [data-column="${CSS.escape(c.key)}"]{display:none}`)).join('');
    api.hidden = [...new Set(gone.flatMap((x) => x.gone.map((c) => c.label)).filter(Boolean))];
    for (const { t, gone: g } of gone) { const table = $(`[data-fit-table="${t.i}"]`, main); if (table) joinGroups(table, new Set(g.map((c) => c.key))); }
    write(); grip.setAttribute('aria-valuenow', String(width)); api.onFit?.();
  }
  const mark = () => { const id = shown(); $$('tr.is-shown', main).forEach((r) => r.classList.remove('is-shown')); if (id) $$(`[data-player="${CSS.escape(id)}"]`, main).forEach((b) => b.closest('tbody tr')?.classList.add('is-shown')); };
  let queued = false, redraw = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (!node.isConnected) return; fit(); mark(); place(); if (redraw) { redraw = false; onDraw(); } }); };
  const watch = new MutationObserver((list) => { if (list.some((r) => r.target === main)) redraw = true; later(); });
  const remember = () => { api.wide = false; store.set('player.wide', false); store.set('player.width', width); };
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId);
    grip.onpointermove = (m) => { width = Math.round(clamp(innerWidth - m.clientX, LEAST, innerWidth - PAGE_LEAST)); write(); };
    grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; remember(); fit(); };
  });
  grip.addEventListener('keydown', (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); width = clamp(width + (e.key === 'ArrowLeft' ? STEP : -STEP), LEAST, innerWidth - PAGE_LEAST); remember(); fit(); });
  const keys = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !dialogsOpen() && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) onEscape(); };
  api.setWide = (on) => { api.wide = on; store.set('player.wide', on); store.set('player.width', 0); fit(); };
  api.mark = mark; api.fit = fit;
  api.close = () => { if (!node.isConnected) return; node.remove(); app.classList.remove('is-docked'); watch.disconnect(); removeEventListener('resize', later); removeEventListener('scroll', place); document.removeEventListener('keydown', keys); hiding = ''; rules().replaceSync(''); $$('tr.is-shown', main).forEach((r) => r.classList.remove('is-shown')); };
  app.append(node); app.classList.add('is-docked'); fit(); mark(); place();
  watch.observe(main, { childList: true, subtree: true }); addEventListener('resize', later); addEventListener('scroll', place, { passive: true }); document.addEventListener('keydown', keys);
  return api;
}
