// Your choices for one player, inside Quick look when it is opened from Front Office: what each one does to your room in four seasons, and a button to plan it.
// Everything is worked out by data/planner.js. Planning never sends anything.
import { h, $ } from '../../lib/dom.js';
import { officeTeam } from '../../data/cap_team.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { firstLeast } from '../../data/planner.js';
import { openDesk, planHref, moveWords, changeWords, windowWords, at, small, button, table, say, known, usd } from './desk.js';
import { startTrade } from './trade_plan.js';
import { moveKey } from '../../data/plans.js';
import { actionMark } from './action_tag.js';

const Effect = (v) => (v === null || v === undefined || v === 0 ? '–' : known(v) ? changeWords(v) : small(changeWords(v)));
/** What can be planned for him: [{ label, move, under, edit }]. */
export function listFor(d, id) {
  const x = d.terms(id), row = d.E.players.get(id), out = [], has = (kind) => (row?.win ?? []).some((w) => w[0] === kind); if (!x) return out;
  const penalty = (v) => (v == null ? 'Penalty not known' : v ? `${usd(v)} penalty in ${d.next}` : 'No penalty');
  out.push({ label: 'Cut now', move: { k: 'cut' }, under: penalty(x.cut) });
  if (x.y.length > 1) out.push({ label: 'Cut after the season', move: { k: 'cut', at: 'end' }, under: penalty(x.end) });
  if (x.mym || has('mym')) for (const years of [2, 3]) out.push({ label: `MYM, ${years === 2 ? 'two' : 'three'} years`, move: { k: 'mym', years }, under: `${usd(x.y[0])} a year` });
  if (x.e1 != null || has('extend')) for (const years of [1, 2]) { const v = x[`e${years}`]; out.push({ label: `Extend ${years === 1 ? 'one year' : 'two years'}`, move: { k: 'ext', years }, under: v == null ? '' : `${usd(v)}${years === 2 ? ' a year' : ''}`, edit: years === 2 && typeof v === 'number' ? 'split' : null }); }
  if (x.tg) out.push({ label: 'Tag', move: { k: 'tag' }, under: x.tg.p == null ? 'Price not known' : `Estimate ${x.tg.al ? 'at least ' : ''}${usd(x.tg.p)}, ${x.tg.s} tag` });
  const later = x.y.slice(1), longer = d.movesOf(id).some((m) => ['ext', 'mym'].includes(m.k) && d.withMoves([m]).items[0]?.ok);
  if (!x.rk && (later.length > 1 || longer)) out.push({ label: 'Restructure', move: { k: 'rs' }, under: 'Move money between years', edit: 'rs' });
  if (x.op) out.push({ label: 'Use the rookie option', move: { k: 'opt' }, under: `${usd(x.op)} in ${d.team.season + x.y.length}` });
  if (row?.st === 'TAXI_SQUAD') out.push({ label: 'Move up from taxi', move: { k: 'up' }, under: 'The salary starts to count' });
  return out.map((o) => ({ ...o, move: { id, ...o.move } }));
}
/** His yearly salaries from next season on, with the plan's other moves applied. */
const yearsAhead = (d, id) => (d.withMoves(d.book.plan.moves.filter((m) => m.k !== 'rs' || m.id !== id)).state.get(id)?.y ?? d.terms(id).y).slice(1);
const whole = (v) => { const n = Number(v); return v !== '' && Number.isInteger(n) && n >= 1000 && n % 1000 === 0 ? n : null; };
export function Editor(d, id, redraw) {
  const e = d.view.edit; if (!e || e.id !== id) return null;
  const split = e.kind === 'split', x = d.terms(id), from = split ? [x.e2, x.e2] : yearsAhead(d, id); if (from.length < 2 || from.some((v) => typeof v !== 'number')) return null;
  const total = from.reduce((a, b) => a + b, 0), least = firstLeast(total), first = split ? d.team.season + x.y.length : d.next, now = d.movesOf(id).find((m) => (split ? m.k === 'ext' && m.first != null : m.k === 'rs'));
  e.v ??= now ? (split ? [now.first, total - now.first] : now.to.slice()) : from.slice(); if (e.v.length !== from.length) e.v = from.slice();
  const why = h('p', { class: 'fo-warn', role: 'status' }), last = h('output', null, usd(e.v.at(-1))), done = () => { d.view.edit = null; redraw(); };
  const move = () => (split ? { k: 'ext', id, years: 2, first: e.v[0] } : { k: 'rs', id, to: e.v.slice() });
  const ok = button('Put in plan', () => { const r = d.place(move()); if (!r.r.ok) return say(r.r.why); d.view.edit = null; if (d.holds(move())) return redraw(); d.toggle(move()); }, { variant: 'pri', fk: 'fo-edit-ok' });
  const check = () => { const bad = e.v.slice(0, -1).some((v) => v === null), rest = bad ? null : total - e.v.slice(0, -1).reduce((a, b) => a + b, 0); e.v[e.v.length - 1] = rest; last.textContent = rest === null ? 'Not known' : usd(rest); const text = bad ? `Use whole thousands, ${usd(1000)} or more.` : (() => { const { r } = d.place(move()); return r.ok ? '' : r.why; })(); why.textContent = text; ok.disabled = !!text; };
  const box = h('div', { class: 'fo-edit' }, h('b', null, split ? 'Split the two added years' : 'Move money between years'), small(`${usd(total)} in all. ${split ? 'Each year' : 'The first year'} must be at least ${usd(least)}. Whole thousands.`),
    h('div', { class: 'fo-row' }, e.v.map((v, i) => h('label', null, String(first + i), i < e.v.length - 1 ? h('input', { class: 'field', type: 'number', step: '1000', min: '1000', inputmode: 'numeric', 'data-fk': `fo-edit-${i}`, value: v ?? '', on: { input: (ev) => { e.v[i] = whole(ev.target.value); check(); } } }) : last))), why, h('div', { class: 'fo-row' }, ok, button('Cancel', done)));
  check(); return box;
}

// Quick look and the page draw themselves from the same plans, so a change made in either reaches both.
let shown = null; const watching = new WeakSet();
function follow(book, node, redraw) { shown = { node, redraw }; if (watching.has(book)) return; watching.add(book); book.watch(() => { if (shown?.node.isConnected) shown.redraw(); }); }
export const planning = () => /^#\/front-office\b/.test(location.hash);

/** x: the player page's own context (see sections.js). null when there is nothing to plan. */
export function Choices(x) {
  const { p, snapshot, me } = x; if (!planning() || !snapshot.contracts || !franchiseById(me)) return null;
  const d = openDesk(snapshot, officeTeam(snapshot, me), x.redraw), mine = p.franchiseId === me, coming = d.book.plan.moves.filter((m) => m.k === 'trade' && m.in.includes(p.id));
  const note = small(`Planning in “${d.book.plan.n}”. Nothing is sent.`), section = (title, ...body) => h('section', { class: 'fo-choices' }, h('h3', null, title), ...body);
  const go = (fill) => { startTrade(d, fill); x.leave(planHref('trade')); };
  if (!mine && !coming.length) {
    const his = p.franchiseId ? d.E.start(p.franchiseId).get(p.id) : null; if (!his) return null;
    const node = section('If you made a trade', table('What he would take from your room', [1, 2, 3].map((k) => String(d.Y[k])), [[1, 2, 3].map((k) => (his.y[k] == null ? '–' : `−${usd(his.y[k])}`))]), h('p', { class: 'fo-row' }, button('Plan a trade', () => go({ fid: p.franchiseId, in: [p.id] })), note));
    follow(d.book, node, x.redraw); return node;
  }
  const leaving = d.book.plan.moves.some((m) => m.k === 'trade' && m.out.includes(p.id)), due = mine ? windowWords(d, p.id) : '', held = d.movesOf(p.id);
  const rows = listFor(d, p.id).map((o) => {
    const name = h('b', actionMark(o.move.k), o.label);
    const edit = (kind, label) => button(label, () => { d.view.edit = { id: p.id, kind }; x.redraw(); $('.fo-edit input')?.focus(); }, { fk: `fo-set-${kind}`, name: `${label.replace('…', '')}: ${o.label}, ${d.nameOf(p.id)}` });
    if (o.edit === 'rs') { const now = held.find((m) => m.k === 'rs'); return { class: now ? 'is-on' : null, cells: [[name, small(now ? moveWords(d, now).replace('Restructure, ', '') : o.under)], small('Same total'), '', '', '', edit('rs', now ? 'Change' : 'Set…')] }; }
    const r = d.withMoves([...coming, o.move], { pk: {}, buys: [], cap: {} }).items.at(-1), on = held.some((m) => moveKey(m) === moveKey(o.move)), split = o.edit === 'split' && held.find((m) => m.k === 'ext' && m.first != null);
    if (!r.ok && !on) return { class: 'is-off', cells: [[name, small(r.why)], '', '', '', '', ''] };
    const when = typeof r.by === 'number' && r.by > d.now && o.move.k !== 'tag' ? `closes ${at(r.by)}` : r.later;
    return { class: on || split ? 'is-on' : null, cells: [[name, small([split ? moveWords(d, split).replace('Extend two years, ', '') : o.under, when].filter(Boolean).join(' · '))], ...(r.ok ? r.d : [null, null, null, null]).map(Effect),
      [button(on ? 'In plan' : 'Plan', () => d.toggle(o.move), { pressed: on, fk: `fo-plan-${o.label}`, name: `${on ? 'Take out of your plan' : 'Plan'}: ${o.label}, ${d.nameOf(p.id)}` }), o.edit === 'split' ? edit('split', 'Split…') : null]] };
  });
  const node = section('Your choices', due ? h('p', { class: 'fo-due' }, due) : null, leaving ? h('p', { class: 'fo-due' }, 'Being traded away in this plan.') : null,
    rows.length ? table('Effect on your room', [['Effect on your room', 'l'], ...d.Y.map(String), h('span', { class: 'sr-only' }, 'Plan')], rows, { cls: 'fo-ch' }) : h('p', null, 'His contract isn’t available, so nothing can be planned.'),
    Editor(d, p.id, x.redraw), h('p', { class: 'fo-row' }, mine ? button('Put in a trade', () => go({ out: [p.id] })) : null, note));
  follow(d.book, node, x.redraw); return node;
}
