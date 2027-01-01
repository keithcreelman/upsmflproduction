// Popovers and panels under the header: the Alerts panel, the More menu, the account menu.
// A popover opens under the header, closes on Escape (focus returns to its opener) and closes when keyboard focus moves outside it,
// so a focused control is never hidden underneath an open panel (WCAG 2.4.11, C6).
import { h, $, focusables } from '../../lib/dom.js';
import { countdown, dateTimeLabel, plural } from '../../format/index.js';
import { Label } from '../label/label.js';
import { urgencyOf } from '../../core/urgency.js';
import { icon } from '../icons.js';

/** createPopovers(host): one popover open at a time. open(key, node, opener); close(); isOpen(key). */
export function createPopovers(host) {
  let current = null;
  const api = {
    isOpen: (key) => !!current && current.key === key,
    close(returnFocus = true) {
      if (!current) return;
      const { node, opener, key } = current; current = null;
      node.remove();
      if (opener) { opener.setAttribute('aria-expanded', 'false'); if (returnFocus && opener.isConnected) opener.focus(); }
      host.dispatchEvent(new CustomEvent('popover-closed', { detail: key }));
    },
    open(key, node, opener, { focus = true, label = key, cls = '' } = {}) {
      if (current) api.close(false);
      const wrap = h('div', { class: 'upop' + (cls ? ' ' + cls : ''), role: 'region', 'aria-label': label }, node);
      host.append(wrap);
      current = { key, node: wrap, opener, quiet: !focus };   // quiet: it opened under a resting mouse, so the keyboard was never moved
      if (opener) opener.setAttribute('aria-expanded', 'true');
      if (focus) { const f = focusables(wrap)[0]; if (f) f.focus(); }
      return wrap;
    },
    get current() { return current; },
  };
  // The header is rebuilt on state changes, so the opener may be a newer copy of the same button: match it by its data-key too.
  const isOpener = (t) => !!current && !!current.opener && (current.opener.contains(t) || (!!t.closest && !!t.closest('[data-key]') && !!current.opener.dataset.key && t.closest('[data-key]').dataset.key === current.opener.dataset.key));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current && !document.querySelector('.udlg-layer')) { e.preventDefault(); api.close(!current.quiet || current.node.contains(document.activeElement)); } });
  document.addEventListener('focusin', (e) => {
    if (!current) return;
    const t = e.target;
    if (current.node.contains(t) || isOpener(t) || (t.closest && t.closest('.udlg-layer'))) return;
    api.close(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!current) return;
    if (current.node.contains(e.target) || isOpener(e.target)) return;
    api.close(false);
  });
  return api;
}

/** Menu({ title?, items:[{ label, hint?, href?, onSelect?, disabled?, external? }|'sep'] }) */
export function Menu({ title, items }) {
  const ul = h('ul', { class: 'umenu' }, items.map((it) => {
    if (it === 'sep') return h('li', { class: 'sep', 'aria-hidden': 'true' });
    const inner = [it.label, it.external ? [' ', icon('external'), h('span', { class: 'sr-only' }, ' (opens outside Desktop 2.0)')] : null, it.hint ? h('span', { class: 'r' }, it.hint) : null];
    if (it.disabled) return h('li', { class: 'muted' }, inner);
    const el = it.href ? h('a', { class: 'ulink-row', href: it.href, on: { click: (e) => it.onSelect && it.onSelect(e) } }, inner) : h('button', { type: 'button', class: 'ulink-row', on: { click: (e) => it.onSelect && it.onSelect(e) } }, inner);
    return h('li', null, el);
  }));
  return h('div', { class: 'upn is-narrow', role: 'group', 'aria-label': title || 'Menu' }, title ? h('div', { class: 'upn-h' }, h('b', null, title)) : null, ul);
}

/**
 * AlertsPanel({ view, checkedAt, scenarioNote?, commissioner?, onDismiss(key), onConfigure(), onRecheck(), onGo(route), inPanel })
 * One list for the header, the panel and Home (the count equals the list, G2-08). Required items first and counted; optional
 * updates below a divider and never counted; "No alerts" only when every check ran (NA12).
 */
export function AlertsPanel({ view, checkedAt, onDismiss, onConfigure, onRecheck, onGo, inPanel = true }) {
  const root = h('div', { class: 'upn', role: inPanel ? 'dialog' : null, 'aria-label': inPanel ? 'Alerts' : null });
  if (!view) {
    root.append(h('div', { class: 'upn-h' }, h('b', null, 'Alerts · checking')), h('div', { class: 'upn-msg' }, h('b', null, 'Checking…')),
      h('div', { class: 'upn-msg' }, h('small', { class: 'uempty' }, 'Nothing is reported complete until every check finishes.')));
    return root;
  }
  const n = view.required.length;
  const head = view.summary === 'unchecked' ? 'Alerts · a check couldn’t run' : n ? `Alerts · ${plural(n, 'action')} required` : 'Alerts';
  root.append(h('div', { class: 'upn-h' }, h('b', null, head), h('span', { class: 'r' }, `Checked ${dateTimeLabel(checkedAt)}`)));
  const go = (i) => h('a', { class: 'ulink', href: `#/${i.link.route}`, on: { click: (e) => { onGo && onGo(i.link.route, e); } } }, `${i.link.label} `, icon('arrow-right'));
  const src = (i) => (i.sources.length > 1 ? ` · Found by ${i.sources.join(' and ')} · shown once` : ` · Found by ${i.sources[0]}`);
  const item = (i, required) => {
    const lvl = required ? urgencyOf(i.due) : null;
    const when = required ? `Due in ${countdown(i.due)}` : dateTimeLabel(i.at).replace(/^[A-Za-z]{3} [A-Za-z]{3} \d+, /, '');
    return h('div', { class: 'upn-it' },
      h('div', null, i.text, h('small', null, `${when}${required ? ' · ' + i.why : ' · a fact, not an obligation'}${src(i)}`)),
      h('div', { class: 'acts' },
        required ? Label({ family: 'urgency', value: lvl, text: `Due · ${countdown(i.due)}` }) : h('button', { type: 'button', class: 'ubtn sm', 'aria-label': `Dismiss this update: ${i.text}`, on: { click: () => onDismiss && onDismiss(i.key) } }, 'Dismiss'),
        go(i)));
  };
  if (view.summary === 'unchecked') {
    root.append(h('div', { class: 'upn-msg' }, h('b', null, `? Not confirmed: ${plural(view.failed.length, 'check')} couldn’t run`)),
      h('div', { class: 'upn-msg' }, h('small', { class: 'uempty' }, 'So this never says “No alerts” or “No actions required”, and nothing is marked complete.')));
    if (n) { root.append(h('div', { class: 'upn-g' }, 'Action required ', h('span', null, '· counted'))); view.required.forEach((i) => root.append(item(i, true))); }
    view.checks.forEach((c) => root.append(h('div', { class: 'upn-it' }, h('div', null, c.name, h('small', null, c.note)), h('div', { class: 'acts' }, c.ok ? Label({ family: 'outcome', value: 'applied', text: 'Clear' }) : Label({ family: 'data', value: 'notVerified', text: 'Couldn’t check' })))));
    root.append(h('div', { class: 'upn-msg' }, h('button', { type: 'button', class: 'ubtn sm', on: { click: (e) => { e.currentTarget.disabled = true; e.currentTarget.setAttribute('aria-busy', 'true'); e.currentTarget.textContent = 'Checking…'; onRecheck && onRecheck(); } } }, 'Check again')));
  } else {
    if (n) { root.append(h('div', { class: 'upn-g' }, 'Action required ', h('span', null, '· counted'))); view.required.forEach((i) => root.append(item(i, true))); }
    else if (view.summary === 'noactions') root.append(h('div', { class: 'upn-msg' }, h('b', null, '✓ No actions required')), h('div', { class: 'upn-msg' }, h('small', { class: 'uempty' }, 'Every check ran. The updates below stay until dismissed, so this is not “No alerts”.')));
    else root.append(h('div', { class: 'upn-msg' }, h('b', null, '✓ No alerts')), h('div', { class: 'upn-msg' }, h('small', { class: 'uempty' }, 'No action required, no updates, and every check ran successfully.')), h('div', { class: 'upn-g' }, 'Checks that ran'),
      ...view.checks.map((c) => h('div', { class: 'upn-it' }, h('div', null, c.name, h('small', null, c.note)), h('div', { class: 'acts' }, Label({ family: 'outcome', value: 'applied', text: 'Clear' })))));
    if (view.updates.length || n) {
      root.append(h('div', { class: 'upn-g upn-dv' }, 'Updates ', h('span', null, '· not counted · dismiss any of these'), h('span', { class: 'r' }, h('button', { type: 'button', class: 'ulink btnlink', on: { click: () => onConfigure && onConfigure() } }, 'Configure →'))));
      if (view.updates.length) view.updates.forEach((i) => root.append(item(i, false))); else root.append(h('div', { class: 'upn-msg' }, h('small', { class: 'uempty' }, 'No updates.')));
    } else if (view.summary === 'noactions') { /* handled above */ }
  }
  root.append(h('div', { class: 'upn-ft' }, 'Facts only, never advice. Configure changes updates; required items can’t be turned off.'));
  return root;
}
