// A destination's menu under the header: what the place is for, its pages with a few words each, what is useful there now, and where the work usually goes next.
//   Mouse: resting on a destination opens it; a click goes to the page.   Touch: the first tap opens it, the second goes.
//   Keyboard: the down arrow opens it and moves in; the arrows move through it; Escape goes back. Enter on the destination goes to the page.
// Every page in a menu is also a tab on its own page, so nothing can be reached only from here.
import { h, $, focusables } from '../../lib/dom.js';
import { icon } from '../icons.js';
import { NAV } from '../../data/nav.js';
import { sectionHref } from '../kit/kit.js';

export const NAV_HINT = 'ush-nav-hint';
export const navKey = (name) => 'nav:' + name;
export function SectionMenu({ name, now = '', here = '', onGo }) {
  const a = NAV[name]; if (!a) return null;
  const link = (cls, href, kids, current = false) => h('a', { class: cls, href, 'aria-current': current ? 'page' : null, on: { click: onGo } }, kids);
  return h('nav', { class: 'upn sec-menu', 'aria-label': `${name} pages` },
    h('div', { class: 'sec-menu-about' }, link('sec-menu-name', '#/' + a.id, [name, ' ', icon('arrow-right')]), h('p', null, a.purpose)),
    h('ul', { role: 'list', class: 'sec-menu-pages' }, a.pages.map(([page, words]) => { const href = sectionHref(a.id, page); return h('li', null, link('sec-menu-page', href, [h('b', null, page), h('small', null, words)], here === href)); })),
    h('div', { class: 'sec-menu-side' }, now ? [h('b', null, 'Right now'), h('p', null, now)] : null, h('b', null, 'Works with'), a.goes.map(([words, to, page]) => link('sec-menu-to', sectionHref(to, page), words))));
}

const OPEN_MS = 110, SWITCH_MS = 60, CLOSE_MS = 240;
/** host holds the header bar and its open panel. show(name, link, { focus }) opens one. The header is drawn again often, so everything is listened for on host. */
export function installSectionMenus({ host, pop, show }) {
  let timer = 0, touched = false, chosen = '';   // chosen: the destination just clicked. Its menu stays shut until the mouse has been somewhere else, or it would open again over the page it led to
  document.addEventListener('pointerover', (e) => { const a = linkAt(e); if (chosen && (!a || nameOf(a) !== chosen)) chosen = ''; });
  const linkAt = (e) => e.target.closest?.('.ush-nav a[data-key]'), nameOf = (a) => a.dataset.key.slice(2), openName = () => (pop.current?.key.startsWith('nav:') ? pop.current.key.slice(4) : null);
  const later = (ms, run) => { clearTimeout(timer); timer = setTimeout(run, ms); };
  const inside = (e) => linkAt(e) || (openName() && pop.current.node.contains(e.target));
  host.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = linkAt(e); if (!inside(e)) return;
    clearTimeout(timer); if (!a) return;
    const name = nameOf(a), on = openName(); if (name === chosen || on === name || (pop.current && !on)) return;   // another panel the reader opened is never replaced by passing over the header
    if (!NAV[name]) { if (on) later(SWITCH_MS, () => pop.close(false)); return; }
    later(on ? SWITCH_MS : OPEN_MS, () => { if (a.isConnected && a.matches(':hover')) show(name, a, { focus: false }); });
  });
  host.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return; const to = e.relatedTarget;
    if (to?.closest?.('.ush-nav a[data-key]') || (openName() && to && pop.current.node.contains(to))) return;
    later(CLOSE_MS, () => { if (openName() && !pop.current.node.contains(document.activeElement)) pop.close(false); });
  });
  host.addEventListener('pointerdown', (e) => { touched = e.pointerType === 'touch'; });
  host.addEventListener('click', (e) => {
    const a = linkAt(e), tap = touched; touched = false; clearTimeout(timer); if (!a) return;
    if (tap && NAV[nameOf(a)] && openName() !== nameOf(a)) { e.preventDefault(); show(nameOf(a), a, { focus: false }); } else { chosen = nameOf(a); if (openName()) pop.close(false); }
  });
  host.addEventListener('keydown', (e) => {
    const a = linkAt(e), menu = openName() && pop.current.node.contains(e.target) ? pop.current.node : null;
    if (a && e.key === 'ArrowDown' && NAV[nameOf(a)]) { e.preventDefault(); if (openName() === nameOf(a)) focusables(pop.current.node)[0]?.focus(); else show(nameOf(a), a, { focus: true }); return; }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!menu || !d) return;
    e.preventDefault(); const all = focusables(menu), i = all.indexOf(document.activeElement) + d;
    if (i < 0) pop.close(true); else all[Math.min(i, all.length - 1)].focus();
  });
}
/** Said once for every destination: how the keyboard opens a menu. */
export const NavHint = () => $('#' + NAV_HINT) ?? h('span', { id: NAV_HINT, hidden: true }, 'Press the down arrow for its pages.');
