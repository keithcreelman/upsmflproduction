// What joins the Players pages: the watchlist star, the comparison picks and how many there are. Any page can change them, so every place that shows them
// is told and stays right without being drawn again.
//   PickBox(p, picks)                 the "Cmp" tick in a row
//   PickTray({picks, nameOf, onOpen}) "Compare (2 of 4)" with the names, Open Compare and Clear
//   onResearch(node, fn)              runs fn after any change, for as long as node is on the page
import { h } from '../../lib/dom.js';
import { Button } from '../controls/controls.js';
import { COMPARE_LIMIT, watchlist, comparison } from './parts.js';
import { RESEARCH_CHANGED } from '../../data/research_event.js';

export function onResearch(node, fn) {
  let seen = false;
  const run = () => { if (node.isConnected) seen = true; else if (seen) return removeEventListener(RESEARCH_CHANGED, run); fn(); };
  addEventListener(RESEARCH_CHANGED, run);
}
export const PickBox = (p, name, picks) => h('input', { type: 'checkbox', 'data-pick': p.id, 'aria-label': `Compare ${name}`, checked: picks.has(p.id), disabled: picks.full && !picks.has(p.id), on: { change: (e) => { if (e.target.checked) picks.add(p.id); else picks.remove(p.id); } } });
/** Ticks and stars already on the page, set to what is true now. */
export function markRows(root, picks, watch) {
  root.querySelectorAll('[data-pick]').forEach((c) => { c.checked = picks.has(c.dataset.pick); c.disabled = picks.full && !c.checked; });
  root.querySelectorAll('[data-star]').forEach((b) => { const on = watch.has(b.dataset.star); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', String(on)); });
}
export function PickTray({ picks, nameOf, onOpen, onClear }) {
  const node = h('div', { class: 'research-tray', role: 'group', 'aria-label': 'Player comparison', hidden: true });
  const draw = () => {
    node.hidden = !picks.size;
    node.replaceChildren(h('strong', { role: 'status' }, `Compare (${picks.size} of ${COMPARE_LIMIT})`), h('span', { class: 'muted' }, picks.ids().map(nameOf).filter(Boolean).join(' · ')),
      Button({ label: 'Open Compare', variant: 'pri', disabled: picks.size < 2, onClick: onOpen }), Button({ label: 'Clear', onClick: () => { picks.clear(); onClear?.(); } }));
  };
  draw(); return { node, draw };
}
/** How many are on the watchlist and in Compare, on the page's own tabs. The number is drawn by the style sheet, so a tab keeps its plain name. */
export function countTabs(nav, franchiseId) {
  const set = (slug, n) => { const a = nav.querySelector(`[data-fk="tab:${slug}"]`); if (!a) return; if (n) a.dataset.count = String(n); else delete a.dataset.count; };
  const draw = () => { set('watchlist', watchlist(franchiseId).list().length); set('compare', comparison(franchiseId).size); };
  draw(); onResearch(nav, draw); return nav;
}
