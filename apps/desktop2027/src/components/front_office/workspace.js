// The top of Decisions & Cap Plan: one selector for every plan, and one strip of figures for the plan that is open. Everything under them, the choices, the
// roster and the moves, is about that plan. Each figure is said here and nowhere else on the page, beside what the team is committed to without it.
import { h, $ } from '../../lib/dom.js';
import { unusedName } from '../../data/plans.js';
import { plural } from '../../format/index.js';
import { StackBar } from '../../lib/svg.js';
import { sub, add } from '../../data/planner.js';
import { roomBasis } from '../../data/cap_room.js';
import { MoneyNeeds, whyAtMost } from './plan_money.js';
import { UndoRedo, planName } from './plan_panel.js';
import { SaveAs } from './scenarios.js';
import { openStarts } from './plan_board.js';
import { Amount, Go, button, small, say, words, lo, shortWords, countWords, midway, planHref, tagTotals, LIM, CAP } from './desk.js';
import { isPhone } from '../../core/screen_size.js';
import { roomKind } from './cap_head.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), later = (sel) => setTimeout(() => $(sel)?.focus());
const FULL = 'Eight plans is the most. Delete one first.';

// ---------- the one selector ----------
/** A name for a plan nobody has named yet: the first number not in use. */
const freeName = (d) => { const used = new Set(d.book.plans.map((p) => p.n.toLowerCase())); let n = d.book.plans.length + 1; while (used.has(`plan ${n}`)) n += 1; return `Plan ${n}`; };
let away = null;   // the press or key that closes the open list, kept once however often the page is drawn
function closeOn(d) {
  away?.(); if (!d.view.managing) { away = null; return; }
  const shut = (back) => { away?.(); d.show({ managing: false, naming: null, saving: false }); if (back) $('[data-fk="fo-manage"]')?.focus(); };
  const press = (e) => { const box = $('.sc-pick'); if (!box) return away?.(); if (e.target.isConnected && !box.contains(e.target)) shut(false); }, key = (e) => { if (e.key === 'Escape' && $('.sc-pick')?.contains(document.activeElement)) { e.preventDefault(); shut(true); } };
  document.addEventListener('pointerdown', press); document.addEventListener('keydown', key);
  away = () => { document.removeEventListener('pointerdown', press); document.removeEventListener('keydown', key); away = null; };
}
/** Create, rename, duplicate, switch, compare and keep a copy: all of it from the plan's own name. */
export function PlanPick(d, at) {
  const { book, view } = d, p = book.plan; if (view.managing && view.managing !== at) Object.assign(view, { managing: false, naming: null, saving: false });   // left open on another page of the plan
  const open = !!view.managing, name = planName(d, p), room = () => book.plans.length < book.most || (say(FULL), false);
  const done = () => { const next = (view.naming ?? '').trim(); view.naming = null; view.managing = false; const free = next && unusedName(book.plans, next, p.id); if (free && free !== p.n) d.change(() => book.rename(free), free === next.slice(0, 40).trim() ? `Now called “${free}”.` : `Now called “${free}”, because another plan has that name.`); else d.draw(); later('[data-fk="fo-manage"]'); };
  const start = (from) => { if (!room()) return; const n = from ? unusedName(book.plans, `${p.n.slice(0, 34)}, copy`) : freeName(d); view.naming = n; d.change(() => book.add(from ? p : null, n), () => (from ? `“${book.plan.n}” is a copy. “${p.n}” stays as it is.` : `“${book.plan.n}” started, with no moves.`)); setTimeout(() => $('#fo-name')?.select()); };
  const item = (q) => { const x = q.id === p.id ? d.x : d.E.evaluate(d.counted(q), { now: d.now }), n = d.counted(q).moves.length, s = d.statusOf(q), bad = s && (n || s.key !== 'unknown') ? midway(s.text) : null;
    return h('li', null, h('button', { type: 'button', class: 'sc-item', 'aria-current': q.id === p.id ? 'true' : null, 'data-fk': `fo-open-${q.id}`, on: { click: () => { view.managing = false; if (q.id === p.id) d.draw(); else d.change(() => book.open(q.id), () => `“${book.plan.n}” is open.`); later('[data-fk="fo-manage"]'); } } },
      h('b', null, planName(d, q)), small(`${n ? countWords(n) : 'No moves'}, ${shortWords(x.room[1])} room in ${d.next}`), bad ? h('small', { class: 'fo-warn' }, bad) : null)); };
  const input = () => h('input', { class: 'field', id: 'fo-name', maxlength: 40, value: view.naming, on: { input: (e) => { view.naming = e.target.value; }, keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } } } });
  closeOn(d);
  return h('div', { class: 'sc-pick' },
    h('button', { type: 'button', class: 'sc-now', 'aria-expanded': String(open), 'aria-controls': open ? 'sc-list' : null, 'data-fk': 'fo-manage', on: { click: () => d.show({ managing: open ? false : at, naming: null, saving: false }) } }, small('Plan'), h('b', null, name), h('i', { 'aria-hidden': 'true' })),
    open ? h('div', { class: 'sc-menu', id: 'sc-list', role: 'group', 'aria-label': 'Plans' },
      h('ul', null, book.plans.map(item)),
      view.naming !== null ? h('div', { class: 'fo-row sc-name' }, h('label', { class: 'fo-inline' }, 'Name ', input()), button('Save name', done, { variant: 'pri' }))
        : view.saving ? SaveAs(d)
          : h('div', { class: 'sc-do' }, button('New', () => start(false), { fk: 'fo-new', variant: 'sm', name: 'New plan' }), button('Duplicate', () => start(true), { fk: 'fo-copy', variant: 'sm', name: `Duplicate “${name}”` }), h('a', { class: 'ubtn sm', href: planHref('compare'), 'data-fk': 'fo-compare' }, book.plans.length > 1 ? `Compare (${book.plans.length})` : 'Compare'), button('Rename', () => { d.show({ naming: p.n }); later('#fo-name'); }, { fk: 'fo-rename', variant: 'sm', name: `Rename “${name}”` }),
            button('Delete', () => d.change(() => book.remove(), `“${p.n}” deleted. Undo brings it back.`), { fk: 'fo-delete', variant: 'sm', name: `Delete “${name}”` }), button('Save a version', () => { d.show({ saving: true }); later('#fo-scenario-name'); }, { fk: 'fo-save-scenario', variant: 'sm', name: `Save a version of “${name}”, which will never change` })),
      h('div', { class: 'sc-do' }, UndoRedo(d)), h('p', { class: 'muted cap' }, Go(`Saved versions${book.saved.length ? ` (${book.saved.length})` : ''}`, planHref('saved')), small(' Copies frozen on the day you kept them.'))) : null);
}
/** The one bar over every page of the plan: which plan, what the board shows, how it is arranged, and the plan's moves. choices: plan_board_view.js, on the board only. */
export function PlanBar(d, at, { openMoves, choices = null }) {
  const n = d.counted(d.book.plan).moves.length, moves = at === 'moves' ? null : button([h('span', { class: 'is-long' }, `${countWords(n)} in this plan`), h('span', { class: 'is-short', 'aria-hidden': 'true' }, countWords(n))], (e) => openMoves(e.currentTarget), { variant: 'pb-moves', fk: 'fo-moves', name: `${countWords(n)} in this plan` });
  return h('div', { class: 'tbar pb-bar', role: 'group', 'aria-label': 'The plan and what the board shows' }, PlanPick(d, at), choices ? choices.nodes : h('a', { class: 'ubtn', href: planHref('plan'), 'data-fk': 'pb-back' }, 'Back to the board'), choices ? h('div', { class: 'pb-by' }, choices.by) : h('span', { class: 'fo-gap' }), choices?.filters ?? null, moves, h('div', { class: 'pb-undo' }, UndoRedo(d)));
}

// ---------- the one strip of figures ----------
const part = (v) => (typeof v === 'number' ? Math.max(0, Math.min(100, (v / CAP) * 100)) : 0);
/** Next season first, in full: room, what is left to spend, players and starting spots. The other seasons' room beside it. Pressing a season shows how it adds up. */
export function Figures(d, rows) {
  const { x, none, team, next } = d, k = d.view.season ?? null, c = d.E.cur, unread = team.cap.room === null, name = planName(d, d.book.plan), starts = openStarts(x), press = (i) => ({ type: 'button', 'aria-expanded': String(k === i), 'data-fk': `fo-yr-${i}`, on: { click: () => d.show({ season: k === i ? null : i }) } });
  const room = (i) => (i === c && unread ? [null, null] : x.room[i]), was = (i) => (i === c && unread ? [null, null] : none.room[i]), moved = (i) => !same(room(i), was(i)), over = (i) => / over$/.test(words(room(i)));
  const how = h('span', { class: 'sr-only' }, '. How it adds up'), left = x.after[1], leftWas = none.after[1];
  const main = [h('button', { ...press(1), class: `fo-yr sc-fig is-main${moved(1) ? ' is-plan' : ''}` }, h('span', { class: 'fo-yr-y' }, `${next} cap room`), h('b', null, Amount(room(1))), small(moved(1) ? `${shortWords(was(1))} without this plan` : roomBasis(c === 1 ? 0 : 1, x.caps[1], !!team.cap.atMost)), how),
    h('div', { class: 'sc-fig is-left' }, h('span', { class: 'fo-yr-y' }, 'Left to spend'), h('b', { class: / over$/.test(words(left)) ? 'fo-over' : null }, Amount(left)), small(`after rookies${x.buy[1] ? ' and planned auction' : ''}`, same(left, leftWas) ? null : h('span', { class: 'is-long' }, `, ${shortWords(leftWas)} without it`))),
    h('div', { class: 'sc-fig' }, h('span', { class: 'fo-yr-y' }, 'Players'), h('b', null, String(x.n)), small(x.need ? `${x.need} more to reach ${LIM.min}` : `need ${LIM.min} to ${LIM.max}`, x.unplaced ? `, ${plural(x.unplaced, 'pick')} not placed` : '')),
    h('div', { class: 'sc-fig' }, h('span', { class: 'fo-yr-y' }, 'Starting spots'), h('b', null, `${x.lineup.filled} of 18`), small(starts.length ? `find ${starts.join(', ')}` : 'all can be filled'))];
  // A phone shows three seasons from the one being played and rolls on with the league year; a later one is a press away, and stays in sight if the plan changes it or it is over the limit
  const away = isPhone() ? d.shown.slice(3).filter((i) => !moved(i) && !over(i)) : [], more = !isPhone() ? 'Other seasons' : away.length ? `${d.view.years ? 'Hide' : 'Show'} ${away.map((i) => d.Y[i]).join(' and ')}` : null;
  const others = d.shown.filter((i) => i !== 1).map((i) => h('button', { ...press(i), class: `fo-yr${moved(i) ? ' is-plan' : ''}${away.includes(i) ? ' is-later' : ''}` }, h('span', { class: 'fo-yr-y' }, `${d.Y[i]}`), h('b', null, Amount(room(i))), small(moved(i) ? `was ${shortWords(was(i))}` : over(i) ? 'over the limit' : isPhone() ? `room, ${roomKind(d, i)}` : 'room'), how));
  return h('section', { class: 'fo-yrs sc-figs', 'aria-label': `“${name}” in figures` }, h('div', { class: 'sc-main' }, main), h('div', { class: `sc-years${d.view.years ? ' is-open' : ''}` }, more ? button(more, () => d.show({ years: !d.view.years }), { variant: 'sc-more', expanded: !!d.view.years, fk: 'sc-years' }) : null, others), k === null || !d.shown.includes(k) ? null : How(d, rows, k));
}
/** One season line by line, with what the money left has to cover. */
function How(d, rows, k) {
  const { x, team } = d, c = d.E.cur, signed = k === c ? (team.cap.active === null || team.cap.ir === null ? null : add(team.cap.active, team.cap.ir)) : sub(x.base[k], x.off[k]), owed = k === c ? team.cap.adjustments : k === 1 ? (x.booked[1] == null ? x.pen[1] : add(x.booked[1], x.pen[1])) : 0, why = k === 1 ? whyAtMost(d) : '';
  const line = (r) => (r.group || r[2] === 'fo-as' ? null : r[1][k] === null || r[1][k] === undefined ? null : h('div', { class: r[2] ?? null }, h('dt', null, r[0]), h('dd', null, typeof r[1][k] === 'string' ? small(r[1][k]) : Amount(r[1][k]))));
  return h('div', { class: 'fo-yr-how' }, h('b', null, `How ${d.Y[k]} adds up`), StackBar([['c1', part(lo(signed))], ['good', part(lo(x.added[k]))], ['c2', part(lo(owed))]], 'fo-stack'),
    h('ul', { class: 'fo-legend' }, [['c1', 'Signed'], ['good', 'Added by this plan'], ['c2', 'Penalties']].map(([z, t]) => h('li', { class: `is-${z}` }, t))), h('dl', null, rows.map(line)), k === 1 ? MoneyNeeds(d) : null, why ? h('p', { class: 'fo-needs' }, small(why)) : null, tagTotals(x, d.next));
}
/** The same figures in a few lines, for the sheet a phone opens over the page. */
export const SheetFigures = (d) => { const { x, next } = d, starts = openStarts(x); return h('dl', { class: 'fo-facts sc-sheet' }, h('dt', null, `${next} cap room`), h('dd', null, Amount(x.room[1])), h('dt', null, 'Left to spend'), h('dd', null, Amount(x.after[1]), small(' after rookies')), h('dt', null, 'Players'), h('dd', null, `${x.n}, need ${LIM.min} to ${LIM.max}`), h('dt', null, 'Starting spots'), h('dd', null, `${x.lineup.filled} of 18`, starts.length ? small(` find ${starts.join(', ')}`) : null)); };
