// The shared kit: ONE heading, ONE set of data states, ONE cap line and ONE action flow for every Desktop 2.0 page.
// A page may not build its own version of any of these. Rules for builders: STANDARDS.md.
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { openDialog } from '../dialog/dialog.js';
import { announce, releaseAnnouncement } from '../../core/announcer.js';
import { isAmount, moneyExact, updatedStamp } from '../../format/index.js';
import { tellOutcome } from './outcome_news.js';
import { hereNow, movedOn, notHere } from '../../core/here.js';

/** PageHead({ title, stamp?, right? }): the title and one line saying how fresh the page is. No explanation paragraphs above the content. */
export const PageHead = ({ title, stamp, right }) => h('div', { class: 'pg-title kit-head' },
  h('h1', { id: 'ups-h1', tabindex: '-1' }, title), stamp ? h('span', { class: 'sub' }, stamp) : null, right || null);

/**
 * Band: where you are and how things stand, once at the top of a page. Dark in every theme, as the Playoffs page and the score band are.
 *   figures: [{ label, value, note?, tone?: 'soon' | 'bad' | 'good', href?, more?: true (left off a phone) }]      extra: a second, quieter line of facts, [[label, value]]
 *   returns [bar, line]: two pieces, so a page may keep only the first in view while it scrolls.
 */
export function Band({ title, sub = null, figures = [], extra = [], right = null, cls = '', heading = true }) {
  const one = (f) => { const inside = [h('small', { class: 'sx-k' }, f.label), h('b', { class: f.tone ? `is-${f.tone}` : null }, f.value), f.note ? h('small', { class: 'sx-n' }, f.note) : null], cl = `sx-fig${f.more ? ' is-more' : ''}`;
    return f.href ? h('a', { class: cl, href: f.href, 'aria-label': f.name ?? null, on: f.on ?? {} }, inside) : h('div', { class: cl }, inside); };
  const bar = h('div', { class: `sx-band ondark${extra.length ? ' has-line' : ''}${cls ? ` ${cls}` : ''}` }, h('div', { class: 'sx-where' }, heading ? h('h1', { id: 'ups-h1', tabindex: '-1' }, title) : h('strong', { class: 'sx-title' }, title), sub ? h('p', null, sub) : null),
    figures.length ? h('div', { class: 'sx-figs' }, figures.filter(Boolean).map(one)) : null, right ? h('div', { class: 'sx-right' }, right) : null);
  return [bar, extra.length ? h('dl', { class: 'sx-line ondark' }, extra.filter(Boolean).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) : null];
}

// The states a read can be in. src/live answers with one of these; a page never makes up its own.
export const READ = Object.freeze(['loading', 'ready', 'stale', 'unavailable', 'failed', 'signed_out', 'not_connected']);
/**
 * FromRead({ read, what, ready, onRetry?, onSignIn? }) -> Node[]
 *   read: { state, data?, readAt? }     what: plain words for the thing being read, e.g. 'your roster'
 *   ready(data): draws the content. It is also drawn for 'stale', under a line saying when the data was read.
 */
export function FromRead({ read, what, ready, onRetry, onSignIn }) {
  const button = (label, onClick) => (onClick ? h('button', { type: 'button', class: 'ubtn sm', on: { click: onClick } }, label) : null);
  const state = read && READ.includes(read.state) ? read.state : 'failed';
  if (state === 'ready') return [].concat(ready(read.data));
  if (state === 'stale') return [StatePanel({ kind: 'stale', title: `Couldn’t refresh ${what}`, body: `This is the last copy. ${updatedStamp(read.readAt)}`, action: button('Try again', onRetry) }), ...[].concat(ready(read.data))];
  if (state === 'loading') return [StatePanel({ kind: 'loading', title: `Loading ${what}…` })];
  if (state === 'signed_out') return [StatePanel({ kind: 'unavailable', title: `Sign in to see ${what}`, action: button('Sign in', onSignIn) })];
  if (state === 'not_connected') return [StatePanel({ kind: 'unavailable', title: `Live data isn’t connected, so ${what} can’t load` })];
  if (state === 'unavailable') return [StatePanel({ kind: 'unavailable', title: `MFL has no answer for ${what} right now`, action: button('Try again', onRetry) })];
  return [StatePanel({ kind: 'error', title: `Couldn’t load ${what}`, body: 'Nothing was changed.', action: button('Try again', onRetry) })];
}

/**
 * CapLine({ cap, next?, spots? }): the cap line, one line as approved. The numbers come ONLY from capRoom() in src/data/cap_room.js.
 *   cap: { season, limit, active, ir, adjustments, used, room, ceilingApplies, missing: string[] }      spots: more [label, value] facts for the same line
 * One unknown part makes the room unknown; it never becomes $0. Over the cap reads as an amount and a word, never color alone.
 */
export function CapLine({ cap, next, spots = [] }) {
  const b = (v) => h('strong', { class: 'num' }, isAmount(v) ? moneyExact(v) : 'not available');
  const figure = (c) => {
    const known = isAmount(c.room) && !c.missing.length, over = known && c.room < 0;
    const parts = isAmount(c.active) && isAmount(c.ir) && isAmount(c.adjustments) ? h('span', { class: 'muted' }, ` (${moneyExact(c.active + c.ir)} salary ${c.adjustments < 0 ? '−' : '+'} ${moneyExact(Math.abs(c.adjustments))} adjustments)`) : null;
    return h('span', { class: `kit-cap-fig${over ? ' is-over' : ''}`, 'data-known': known ? 'yes' : 'no' },
      `${c.season} ${c.projected ? '' : 'cap '}`, b(c.used), c.projected ? ' salary' : ' counted', parts, ' · ',
      known ? [h('span', { class: 'kit-cap-room' }, c.atMost ? (over ? 'at least ' : 'at most ') : '', b(Math.abs(c.room)), over ? ' over the cap' : ' room'), over && c.ceilingApplies !== true ? h('span', { class: 'muted' }, c.ceilingApplies === false ? ' · until the auction to get under' : ' · whether the limit applies now can’t be confirmed') : null]
        : h('span', null, `room not available, missing ${c.missing.join(' and ') || 'cap figures'}`),
      known && c.projected ? h('span', { class: 'kit-cap-soft' }, ' Provisional') : null);
  };
  return h('section', { class: 'kit-cap', 'aria-label': 'Cap room' }, [figure(cap), next ? figure(next) : null, ...spots.map(([label, value]) => h('span', { class: 'kit-cap-fig' }, `${label} `, h('strong', { class: 'num' }, String(value))))]);
}

export const OUTCOMES = Object.freeze({
  confirmed: Object.freeze({ kind: 'success', title: 'Completed. MFL shows the change.' }),
  not_confirmed: Object.freeze({ kind: 'stale', title: 'Pending. It was sent, but MFL hasn’t confirmed it. Check MFL before trying again.' }),
  refused: Object.freeze({ kind: 'error', title: 'Failed. Nothing was changed.' }),
  sending_off: Object.freeze({ kind: 'unavailable', title: 'Sending is turned off in this version. Nothing was sent.' }),
});
/** The last thing an owner reads before a live transaction, the same words everywhere. sending: whether this copy sends at all. */
export const LIVE_WORDS = 'This is a live transaction and will be submitted to MFL.';
export const LiveNotice = (sending = true) => h('div', { class: 'kit-live', role: 'note' }, h('strong', null, LIVE_WORDS), sending ? null : h('span', null, 'Sending is off in this private version, so nothing will be sent.'));
/**
 * openAction({ title, review, confirm, run, opener }): the only way to start a league action.
 * Step 1 reviews what will change. Step 2 sends once: a second click does nothing. Step 3 is a receipt that stays open until closed.
 *   review: Node[]      run(why): Promise<{ outcome, message?, lines? }>      outcome: one of OUTCOMES; anything else reads as not confirmed
 * It belongs to what was on the screen when it opened. After that has changed, the confirming button refuses, whether the window is still open or not.
 * why(): the same question for the last moment before a send: the reason in words, or null.
 */
export function openAction({ title, review, confirm, run, opener, from = hereNow() }) {
  let sent = false;
  const body = h('div', { class: 'kit-action' }, review);
  const why = () => notHere(from);
  const dlg = openDialog({ title, returnFocus: opener, body, from, actions: [{ label: 'Cancel', reason: 'cancel' }, { label: confirm, variant: 'pri', keepOpen: true, onClick: async () => {
    if (sent) return; sent = true;
    const buttons = [...dlg.dialog.querySelectorAll('.udlg-f button')], late = why();
    buttons.forEach((b) => { b.disabled = true; });
    if (!late) { dlg.setBusy(true); body.replaceChildren(StatePanel({ kind: 'loading', title: 'Sending…', body: 'Keep this open.' })); }
    let r; if (late) r = { outcome: 'refused', message: late }; else try { r = await run(why); } catch { r = { outcome: 'not_confirmed' }; }
    if (!late && ['page', 'team'].includes(movedOn(from))) dlg.kept = true;   // the reader went on while it was out: its answer stays until they close it
    const known = OUTCOMES[r && r.outcome] || OUTCOMES.not_confirmed, o = r && r.title ? { kind: known.kind, title: r.title } : known;   // title: a practice step says so
    if (!late && !r?.title && OUTCOMES[r?.outcome] !== OUTCOMES.sending_off) tellOutcome({ title, outcome: OUTCOMES[r?.outcome] ? r.outcome : 'not_confirmed', message: r?.message ?? null, lines: r?.lines ?? [], sendId: r?.sendId ?? null, at: Date.now() });   // a practice step and a send that is off sent nothing
    dlg.setBusy(false);
    body.replaceChildren(StatePanel({ kind: o.kind, title: o.title, body: (r && r.message) || null }), ...((r && r.lines) || []).map((t) => h('p', null, t)), ...(r?.more ? [r.more] : []));
    buttons.forEach((b, i) => { if (i === 0) { b.disabled = false; b.textContent = 'Close'; b.focus(); } else b.remove(); });
    releaseAnnouncement('action'); announce('action', o.title);
  } }] });
  return dlg;
}

// Sections inside a page have their own address (#/<area>/<section>), so links, the Back button and a reload all land in the right place.
export const sectionSlug = (name) => String(name).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const sectionHref = (area, name) => `#/${area}/${sectionSlug(name)}`;
/** The section named in the address, or the first one. */
export function sectionFrom(sections, hash = location.hash) {
  const slug = (/^#\/[a-z0-9-]+\/([a-z0-9-]+)/i.exec(hash || '') || [])[1];
  const asked = (slug || '').toLowerCase(), near = asked ? sections.filter((s) => sectionSlug(s).startsWith(asked)) : [];
  return sections.find((s) => sectionSlug(s) === asked) || (near.length === 1 ? near[0] : sections[0]);
}
/** The parts of the address after the section: #/game-day/scoreboard/week-15 → ['week-15']. */
export const viewParts = (hash = location.hash) => (hash || '').replace(/^#\/?/, '').split('/').slice(2).map((x) => x.toLowerCase());
/** Keeps the address in step with a view chosen on the page, so a reload, a bookmark or a shared link opens the same one. Adds no Back step. */
export const keepView = (area, section, ...parts) => { const to = [sectionHref(area, section), ...parts.filter(Boolean)].join('/'); if (location.hash !== to) history.replaceState(history.state, '', to); };
/** SectionTabs({ area, label, sections, active, words? }): real links; the router redraws the page on the chosen section. words(name): what a tab reads when that isn't its name. */
export const SectionTabs = ({ area, label, sections, active, words = (s) => s }) => h('nav', { class: 'fo-nav kit-tabs', 'aria-label': label },
  sections.map((s) => h('a', { class: 'ubtn', href: sectionHref(area, s), 'aria-current': s === active ? 'page' : null, 'data-fk': `tab:${sectionSlug(s)}` }, words(s))));
