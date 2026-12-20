// Card: a titled container for a peer object. Optionally collapsible (R02-1: UPS Center, My snapshot and League pulse may be collapsed;
// Needs You and the spotlight may not). The heading level is the caller's, so the page outline stays correct.
// Card({ id, title, level = 2, right?, collapse?: { collapsed, onToggle, locked? }, pinned?, children })
//   `locked` keeps a card expanded and removes the toggle (an urgent obligation can never be hidden).
import { h, uid } from '../../lib/dom.js';

export function Card({ id, title, level = 2, right, collapse, pinned, children = [] }) {
  const bodyId = uid('card-b');
  const collapsed = !!(collapse && collapse.collapsed && !collapse.locked);
  const body = h('div', { class: 'ucard-b', id: bodyId, hidden: collapsed ? true : null }, children);
  let toggle = null;
  if (collapse && !collapse.locked) {
    toggle = h('button', { type: 'button', class: 'ucard-toggle', 'aria-expanded': String(!collapsed), 'aria-controls': bodyId, 'data-fk': `${id}-toggle`, 'aria-label': `${collapsed ? 'Expand' : 'Collapse'} ${title}`, on: { click: () => collapse.onToggle && collapse.onToggle(!collapsed) } }, collapsed ? 'Expand' : 'Collapse');
  }
  return h('section', { class: `ucard${pinned ? ' is-pinned' : ''}`, id, 'aria-labelledby': `${bodyId}-h` },
    h('div', { class: 'ucard-h' }, h(`h${level}`, { id: `${bodyId}-h` }, title), h('span', { class: 'r' }, right || null, toggle)), body);
}
