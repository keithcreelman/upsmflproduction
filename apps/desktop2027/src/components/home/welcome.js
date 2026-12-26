// The first-visit welcome (UT4, UV1; utilities board 9): one line, three points and two buttons. No tour. Once closed, however it is closed, that owner never sees it
// again in this browser; what it says stays in Rules & Help. Only for a signed-in owner on their own Home.
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { ownThings, whose } from '../../core/whose.js';
import { WELCOME_ON } from '../../data/welcome.js';
import { openDialog, dialogsOpen } from '../dialog/dialog.js';
import { sectionHref } from '../kit/kit.js';
const KEY = 'welcomed', own = ownThings(store);
export const welcomeDue = () => WELCOME_ON && !!whose() && own.get(KEY) !== true;
/** today: what Alerts says now, in words, or null when it can't be known. */
export function openWelcome({ today = null } = {}) {
  if (!welcomeDue() || dialogsOpen()) return null;
  const point = (name, text) => [h('dt', null, name), h('dd', null, text)], href = sectionHref('rules-help', 'Where did everything go?');
  return openDialog({ title: 'Welcome to the new UPS site', body: [h('p', { class: 'wl-line' }, 'Same league, same rules, same MFL underneath.'),
    h('dl', { class: 'wl-points' }, point('Alerts', 'What you must do, with the deadline, then optional updates.' + (today ? ` Today: ${today}.` : '')), point('Search', 'Players, rules, pages and old Classic MFL page names.'), point('Moved?', '“Where did everything go?” lists every old page and its new home.')),
    h('p', { class: 'muted cap' }, 'The full guide stays in Rules & Help.')],
  actions: [{ label: 'Got it', variant: 'pri' }, { label: 'Where did everything go?', onClick: () => { location.hash = href; } }], onClose: () => own.set(KEY, true) });
}
