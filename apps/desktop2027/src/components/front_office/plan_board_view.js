// The Cap Plan's one board. Everybody on the roster stands in one of three groups: signed for next season, expiring with nothing decided, or going back to the auction.
// It is read by position or by deadline; the groups, the words and the filters are the same both ways. A player only this plan keeps is boxed, and the word Planned is
// always written: he is never shown as under contract. What the board says is worked out by data/planner.js and data/expiring.js; nothing here decides or sends anything.
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { plural } from '../../format/index.js';
import { expiring } from '../../data/expiring.js';
import { easternDay } from '../../data/cap_team.js';
import { movesOf } from '../../data/league_season.js';
import { day } from '../../data/planner.js';
import { pending } from '../../live/pending.js';
import { openDialog } from '../dialog/dialog.js';
import { KINDS, optionsOf, openDecision } from './decision.js';
import { depthOf, CoverCell, Strength, Superflex } from './next_season_view.js';
import { Go, Choice, Tag, button, select, small, words, shortWords, lo, at, brief, moveWords, leftWords, usd } from './desk.js';
import { halfUpText } from '../../data/half_up.js';

const NAMES = { QB: 'Quarterbacks', RB: 'Running backs', WR: 'Wide receivers', TE: 'Tight ends', PK: 'Kickers', PN: 'Punters', DL: 'Defensive linemen', LB: 'Linebackers', DB: 'Defensive backs' };
const BY = 'office.plan.by', WAYS = [['position', 'By position'], ['deadline', 'By deadline']];
export const DECISIONS = Object.freeze(KINDS.map(([slug, label]) => [slug, label]));
/** How the board is read, kept in this browser. */
export const boardBy = () => (store.get(BY, null) === 'deadline' ? 'deadline' : 'position');
export const setBy = (v) => store.set(BY, v);
/** What the board is narrowed to, for this visit. */
export const narrowOf = (d) => (d.view.board ??= { pos: '', who: '', find: '' });

// ---------- where a player stands ----------
/**
 * One contract, in one of the three groups: { group: 'signed' | 'expiring' | 'back', how, move, why }.
 *   signed    how: 'under' a contract that runs into next season · 'planned', only this plan keeps him
 *   back      how: 'planned', the owner's own choice in this plan · 'required', the rule or a closed window leaves no way to keep him
 *   expiring  nothing decided. how: 'open', or 'check' when the commissioner has to settle a rule
 * null when his contract can't be read.
 */
export function standing(d, r) {
  if (!d.terms(r.id)) return null;
  const now = d.x.state.get(r.id)?.y?.[1] ?? null, was = d.none.state.get(r.id)?.y?.[1] ?? null, held = d.x.items.filter((z) => z.ok && !z.done && z.m.k !== 'trade' && z.m.id === r.id).map((z) => z.m), cut = held.find((m) => m.k === 'cut') ?? null;
  if (now !== null) return { group: 'signed', how: was === null ? 'planned' : 'under', move: held.at(-1) ?? null, why: '' };
  if (cut || was !== null) return { group: 'back', how: 'planned', move: cut, why: cut ? moveWords(d, cut).toLowerCase() : 'in this plan' };
  const e = expiring(r); if (e?.state === 'required') return { group: 'back', how: 'required', move: null, why: r.tagLimit?.tagged ? `tagged in ${d.team.season - (r.ended ? 1 : 0)}` : 'by the tag rule', full: e.why };
  if (e?.state === 'none') return { group: 'back', how: 'required', move: null, why: 'no option left', full: e.why };
  if (d.book.plan.go.includes(r.id)) return { group: 'back', how: 'planned', move: null, why: 'your choice' };
  return { group: 'expiring', how: e?.state === 'check' ? 'check' : 'open', move: null, why: e?.why ?? '' };
}
/** The players this team released this season whom nobody has: MFL shows each move, so these are the confirmed ones. [{ id, name, pos, at }], latest first. */
export function released(d) {
  const out = new Map(), gone = ['freeAgent', 'blindBid', 'commissioner'];
  for (const r of movesOf(d.snapshot) ?? []) if (r.franchiseId === d.me && gone.includes(r.kind)) for (const ref of r.removed ?? []) { const p = ref[0] === 'p' ? d.player(ref.slice(1)) : null; if (p && !p.franchiseId && !(out.get(p.id)?.at >= r.at)) out.set(p.id, { id: p.id, pos: p.pos, at: r.at }); }
  return [...out.values()].sort((a, b) => b.at - a.at);
}

// ---------- the board ----------
const best = (a, b) => (b.r.ppg ?? -1) - (a.r.ppg ?? -1), can = (z, kinds) => z.options.some((o) => (o.ok || o.on) && (!kinds || kinds.includes(o.k)));
const WORD = { mym: 'MYM', ext: 'Extend', tag: 'Tag', rs: 'Restructure', opt: 'Rookie option', up: 'Move up' };
const DAY = 864e5;
/** The day alone, and the hour too once it is less than two days away: the player's own window has the exact time. */
const soonDay = (ms, now) => { const t = brief(ms, now); return ms - now < 2 * DAY ? t.replace(':00', '') : t.replace(/,? \d+:\d\d.*$/, ''); };
/** When a choice can be made, after its name: "to Sat", "from Jan 7", "later". */
const when = (d, o) => { const s = o.act; return o.stage === 'ask' ? 'awaiting review' : s?.st === 'open' && o.stage === 'open' ? (s.to ? `to ${soonDay(s.to, d.now)}` : 'now') : s?.st === 'soon' ? `from ${soonDay(s.from, d.now)}` : s?.st === 'next' ? `in ${d.next}` : o.stage === 'open' ? 'now' : 'later'; };
const openOne = (d, id, node, key = null) => openDecision(d.snapshot, d.me, id, node, key);
const Who = (d, r) => h('button', { type: 'button', class: 'fo-nm', 'aria-haspopup': 'dialog', 'data-player': r.id, 'data-fk': `pb-${r.id}`, on: { click: (e) => openOne(d, r.id, e.currentTarget) } }, d.nameOf(r.id), h('span', { class: 'sr-only' }, ', all contract options'));
/** One outlined label for each kind of choice: solid while it is open, dashed until it opens. Pressing one opens that choice. */
const Ways = (d, { r, options }, kinds) => [...new Set(options.filter((o) => !o.cut && (o.ok || o.on) && (!kinds || kinds.includes(o.k))).map((o) => o.k))].map((k) => { const o = options.find((q) => q.k === k && (q.ok || q.on)), text = `${WORD[k]} ${when(d, o)}`;
  return h('button', { type: 'button', class: `pb-way for-${o.kind ?? 'none'}${o.stage === 'open' ? '' : ' is-later'}`, 'aria-haspopup': 'dialog', 'aria-label': `${text}: ${r.name}`, 'data-fk': `pb-${r.id}-${k}`, on: { click: (e) => openOne(d, r.id, e.currentTarget, options.find((q) => q.k === k && q.on)?.key ?? o.key) } }, text); });
const Wait = (d, r) => (pending.about(d.me, r.id) ? Tag('Pending', 'is-off') : null), ppg = (r) => (r.ppg == null ? null : small(`${halfUpText(r.ppg)} PPG`));
const pay = (d, r) => { const a = d.x.state.get(r.id)?.y?.[1]; return a == null ? 'Not known' : shortWords(a); };
/** Under contract: a plain line. Only in this plan: a box in the choice's color that says "Planned:" and what. */
function Signed(d, z, kinds) {
  const { r, s } = z, facts = [pay(d, r), r.status === 'ir' ? 'on IR' : null].filter(Boolean).join(' · ');
  if (s.how === 'planned') { const kind = z.options.find((o) => o.k === s.move?.k)?.kind; return h('li', { class: `pb-p is-planned${kind ? ` for-${kind}` : ''}`, 'data-row': r.id }, Who(d, r), h('b', { class: 'pb-will' }, `Planned: ${s.move ? moveWords(d, s.move).replace(/, (estimate )?(at least )?\$[\d,]+.*$| at \$[\d,]+$/, '') : 'kept'}`), small(s.move?.k === 'tag' ? `est. ${facts}` : facts), Wait(d, r)); }
  return h('li', { class: 'pb-p', 'data-row': r.id }, Who(d, r), small(facts), s.move ? h('span', { class: `pb-will for-${z.options.find((o) => o.k === s.move.k)?.kind ?? 'none'}` }, `Planned: ${moveWords(d, s.move).toLowerCase()}`) : null, kinds ? Ways(d, z, kinds) : null, Wait(d, r));
}
const Undecided = (d, z, kinds) => h('li', { class: 'pb-p', 'data-row': z.r.id }, Who(d, z.r), ppg(z.r), z.s.how === 'check' ? h('span', { class: 'pb-is', title: z.s.why }, 'Commissioner to settle') : null, Ways(d, z, kinds), Wait(d, z.r));
const HOW = { planned: 'Planned', required: 'Required', confirmed: 'Confirmed' };
const Back = (d, { r, s }) => h('li', { class: 'pb-p', 'data-row': r.id }, Who(d, r), h('span', { class: `pb-is is-${s.how}` }, HOW[s.how]), small(s.why), Wait(d, r));
/** Released already. Folded, because it is over: nothing here can be decided. */
const Gone = (d, list, key) => (list.length ? h('details', { class: 'pb-gone', 'data-more': `pb-gone-${key}` }, h('summary', { 'data-fk': `pb-gone-${key}` }, h('span', { class: 'pb-is is-confirmed' }, HOW.confirmed), ` ${list.length} released, on no team now`), h('ul', { class: 'pb-list' }, list.map((p) => h('li', { class: 'pb-p' }, h('span', null, d.nameOf(p.id)), small(`${p.pos}, ${day(easternDay(p.at))}`))))) : null);
const Taxi = (d, list) => (list.length ? h('p', { class: 'pb-taxi' }, h('b', null, 'Taxi: '), list.map((z, i) => [i ? ', ' : '', Who(d, z.r), small(` ${pay(d, z.r)}`)])) : null);
const posOf = (d, b) => b.pos || (b.who ? d.player(b.who)?.pos : '') || '';
const Buys = (d, list) => list.map((b) => h('li', { class: 'pb-p is-planned' }, b.who ? h('span', null, d.nameOf(b.who)) : h('span', null, b.pos ? `One ${b.pos}` : 'One player'), h('b', { class: 'pb-will' }, 'Planned: auction buy'), small(usd(b.amt))));
const list = (...items) => { const all = items.flat().filter(Boolean); return all.length ? h('ul', { class: 'pb-list' }, all) : null; };
/** The three cells of one row. */
function cells(d, zs, { kinds, buys = [], gone = [], key }) {
  const of = (g) => zs.filter((z) => z.s.group === g), signed = of('signed'), taxi = signed.filter((z) => d.x.state.get(z.r.id)?.taxi), on = signed.filter((z) => !taxi.includes(z)), cost = (z) => lo(d.x.state.get(z.r.id)?.y?.[1]) ?? -1, order = { required: 0, planned: 1 };
  return [[list(on.sort((a, b) => (a.s.how === 'planned') - (b.s.how === 'planned') || cost(b) - cost(a)).map((z) => Signed(d, z, kinds)), Buys(d, buys)), Taxi(d, taxi)], [list(of('expiring').sort(best).map((z) => Undecided(d, z, kinds)))], [list(of('back').sort((a, b) => order[a.s.how] - order[b.s.how] || best(a, b)).map((z) => Back(d, z))), Gone(d, gone, key)]].map((c) => c.filter(Boolean));
}
const GROUPS = (d) => [[`Signed for ${d.next}`, 'Boxed and marked Planned: only in this plan.'], [d.E.cur ? `Expired with ${d.next - 1}` : `Expiring after ${d.next - 1}`, 'No decision yet. Every open option is shown.'], ['Back to Auction', 'Planned, required or confirmed']];
/** rows: [{ key, head, cells }]. On a phone each row is a card and each group has its own heading. */
function Grid(d, caption, first, rows) {
  const groups = GROUPS(d);
  return h('table', { class: 'pb', role: 'table' }, h('caption', { class: 'sr-only' }, caption), h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('th', { scope: 'col', role: 'columnheader' }, first), groups.map(([t, note]) => h('th', { scope: 'col', role: 'columnheader' }, t, small(note))))),
    h('tbody', { role: 'rowgroup' }, rows.map((r) => h('tr', { role: 'row', class: r.cls ?? null, 'data-key': r.key }, h('th', { scope: 'row', role: 'rowheader' }, r.head), r.wide ? h('td', { role: 'cell', colspan: '3', class: 'is-wide' }, r.wide) : r.cells.map((c, i) => h('td', { role: 'cell', class: c.length ? null : 'is-none', 'data-label': i === 1 && !d.E.cur ? 'Expiring, undecided' : groups[i][0] }, c.length ? c : h('span', { class: 'sr-only' }, 'Nobody')))))));
}
const deadlineHead = (d, title, note, n, notes = null) => [h('span', { class: 'pb-t' }, title), note ? h('span', { class: `pb-n${note.close ? ' is-close' : ''}` }, note.text ?? note) : null, h('span', { class: 'pb-n' }, plural(n, 'player')), notes];
/** The board, narrowed to what the bar asks for. decide: the address of one kind of choice, or ''. byDeadline: decisions_page.js's own sorting by the next day to decide. */
export function Board(d, { decide, byDeadline, tagRoom, tagNote = null }) {
  const v = narrowOf(d), kinds = KINDS.find((k) => k[0] === decide)?.[2] ?? null, q = v.find.trim().toLowerCase(), by = boardBy(), open = !kinds && !q && !v.who;
  const fits = (z) => z.s && (!v.pos || z.r.pos === v.pos) && (!kinds || can(z, kinds)) && (!q || z.r.name.toLowerCase().includes(q)) && (!v.who || (v.who === 'planned' ? z.s.how === 'planned' || !!z.s.move : z.s.group === v.who));
  const all = d.team.rows.map((r) => ({ r, s: standing(d, r), options: d.terms(r.id) ? optionsOf(d, r) : [] })), unread = all.filter((z) => !z.s).map((z) => z.r.name), shown = all.filter(fits), of = new Map(shown.map((z) => [z.r.id, z]));
  const gone = !kinds && (!v.who || v.who === 'back') ? released(d).filter((p) => (!v.pos || p.pos === v.pos) && (!q || d.nameOf(p.id).toLowerCase().includes(q))) : [], buys = kinds || (v.who && v.who !== 'planned') || q ? [] : d.book.plan.buys;
  let rows;
  if (by === 'deadline') {
    const b = byDeadline(d, kinds), row = (key, title, note, zs, extra = null) => { const mine = zs.map((z) => of.get(z.r.id)).filter(Boolean); return mine.length ? { key, head: deadlineHead(d, title, note, mine.length, extra), cells: cells(d, mine, { kinds, key }) } : null; };
    rows = [...b.due.map((g, i) => row(`due-${i}`, g.open ? `By ${at(g.at)}` : `Opens ${g.opens} ET`, g.open ? { text: leftWords(g.at, d.now), close: g.at - d.now < 3 * 864e5 } : `closes ${brief(g.at, d.now)}`, g.list)),
      row('tags', 'Offseason choices', null, b.tags, open ? tagRoom : null), row('none', d.E.cur ? `Contract ended with ${d.next - 1}` : 'Nothing left to decide', null, b.none), row('signed', 'No deadline', d.E.cur ? null : `signed past ${d.team.season}`, b.signed)].filter(Boolean);
  } else {
    const depth = depthOf(d, d.x);
    rows = depth.map((p) => { const mine = shown.filter((z) => z.r.pos === p.pos), b = buys.filter((x) => posOf(d, x) === p.pos); if (v.pos && v.pos !== p.pos) return null; if (!open && !mine.length) return null;
      return { key: p.pos, head: [h('span', { class: 'pb-t' }, NAMES[p.pos]), h('span', { class: 'pb-cost' }, p.signed.length ? [h('b', null, words(p.cost)), small(` ${p.signed.some((r) => d.movesOf(r.id).some((m) => m.k === 'tag')) ? 'est. ' : ''}in ${d.next}`)] : small('Nobody signed')), h('span', { class: 'pb-n' }, CoverCell(p), `, starts ${p.need}`), p.signed.length ? h('span', { class: 'pb-n pb-strong' }, Strength(d, p)) : null], cells: cells(d, mine, { kinds, buys: b, key: p.pos }) }; }).filter(Boolean);
    const apart = (pos) => !depth.some((p) => p.pos === pos), odd = shown.filter((z) => apart(z.r.pos)), any = v.pos ? [] : buys.filter((x) => apart(posOf(d, x))); if (odd.length || any.length) rows.push({ key: 'odd', head: [h('span', { class: 'pb-t' }, odd.length ? 'No position' : 'Any position')], cells: cells(d, odd, { kinds, buys: any, key: 'odd' }) });
    const { flex, sf, df } = d.x.lineup, spot = (name, n, short, note) => h('li', null, h('b', null, name), small(` starts ${n}. `), short ? h('b', { class: 'nx-short' }, `${short} to find. `) : 'Covered. ', note);
    if (open && !v.pos) rows.push({ key: 'flex', cls: 'is-flex', head: [h('span', { class: 'pb-t' }, 'Flex spots')], wide: h('ul', { class: 'pb-flex' }, spot('Flex', 2, flex, small('RB, WR or TE beyond the ones above')), spot('Superflex', 1, sf, Superflex(d, depth, sf > 0)), spot('Defensive flex', 1, df, small('DL, LB or DB beyond the ones above'))) });
  }
  if (gone.length) rows.push({ key: 'gone', cls: 'is-gone', head: [h('span', { class: 'pb-t' }, 'Already released'), h('span', { class: 'pb-n' }, 'free agents now')], cells: cells(d, [], { gone, key: 'all' }) });
  const table = rows.length ? Grid(d, `${d.next} roster ${by === 'deadline' ? 'by deadline' : 'by position'}`, by === 'deadline' ? 'Deadline' : 'Position', rows) : h('p', { class: 'muted pb-empty' }, v.who === 'planned' ? 'Nothing planned yet. Press a player, then Plan.' : 'Nobody on this roster matches.');
  return { node: [table, open && by === 'position' ? tagNote : null, unread.length && open ? h('p', { class: 'muted' }, `Contract not available: ${unread.join(', ')}.`) : null, h('p', { class: 'pb-key' }, h('span', { class: 'pb-way is-key' }, 'Solid'), ' open now ', h('span', { class: 'pb-way is-key is-later' }, 'Dashed'), ' opens later ', h('span', { class: 'pb-is is-planned' }, HOW.planned), ' only in your plan ', h('span', { class: 'pb-is is-required' }, HOW.required), ' a rule or a closed window decides ', h('span', { class: 'pb-is is-confirmed' }, HOW.confirmed), ' MFL shows it ', Go('All league dates in Calendar', '#/league/calendar/my-calendar'))], n: shown.length, all: all.length, list: shown };
}

// ---------- the bar's own choices ----------
const STATUS = (d) => [['', 'Every status'], ['signed', `Signed for ${d.next}`], ['expiring', d.E.cur ? `Expired with ${d.next - 1}` : 'Expiring, undecided'], ['back', 'Back to Auction'], ['planned', 'Planned']];
/** decide: the choice shown. set(change): decide goes in the address, the rest is kept for the visit. auction: whether anyone here has auction years to set. */
export function BoardChoices(d, { decide, set, auction }) {
  const v = narrowOf(d), dec = [['', 'Every decision'], ...DECISIONS, ...(auction ? [['auction-contracts', 'Auction years']] : [])], pos = [['', 'Every position'], ...Object.entries(NAMES)], on = [decide, v.pos, v.who, v.find.trim()].filter(Boolean).length, by = boardBy();
  const picks = (id, now) => [['Decision', select(`${id}-decide`, 'Decision', dec, decide, (x) => now({ decide: x }))], ['Position', select(`${id}-pos`, 'Position', pos, v.pos, (x) => now({ pos: x }))], ['Contract status', select(`${id}-who`, 'Contract status', STATUS(d), v.who, (x) => now({ who: x }))]];
  const find = (id, now) => h('input', { type: 'search', class: 'field', id, placeholder: 'Find a player', 'aria-label': 'Find a player', value: v.find, on: { input: (e) => now({ find: e.target.value }) } });
  const sheet = (e) => { const ref = e.currentTarget; openDialog({ title: 'Filters', returnFocus: ref, body: [...picks('pb-s', set).map(([t, n]) => h('div', { class: 'fo-sheet-l' }, h('b', null, t), h('div', null, n))), h('div', { class: 'fo-sheet-l' }, h('b', null, 'Find'), h('div', null, find('pb-s-find', set)))], actions: [{ label: 'Reset', reason: 'reset', onClick: () => set({ decide: '', pos: '', who: '', find: '' }) }, { label: 'Done', variant: 'pri', reason: 'go' }] }); };
  return { on, nodes: [...picks('pb', set).map(([, n]) => n), find('pb-find', set)], filters: button(on ? `Filters (${on})` : 'Filters', sheet, { variant: 'fo-more-filters', fk: 'pb-filters' }), by: [Choice('Arrange the board', WAYS, by, (x) => { setBy(x); d.draw(); }), select('pb-by', 'Arrange the board', WAYS, by, (x) => { setBy(x); d.draw(); })] };
}
/** How many are shown, and each thing the board is narrowed by, with a way to take it off. Nothing when it isn't narrowed. */
export function Narrowed(d, { decide, set, n, all }) {
  const v = narrowOf(d), chip = (text, change, key) => h('button', { type: 'button', class: 'fo-take', 'data-fk': `pb-off-${key}`, 'aria-label': `Take off: ${text}`, on: { click: () => { set(change); $('[data-fk="pb-reset"],[data-fk="fo-manage"]')?.focus(); } } }, text, h('span', { 'aria-hidden': 'true' }, ' ×'));
  const chips = [decide ? chip(DECISIONS.find((x) => x[0] === decide)?.[1] ?? 'Auction years', { decide: '' }, 'decide') : null, v.pos ? chip(NAMES[v.pos], { pos: '' }, 'pos') : null, v.who ? chip(STATUS(d).find((x) => x[0] === v.who)[1], { who: '' }, 'who') : null, v.find.trim() ? chip(`“${v.find.trim()}”`, { find: '' }, 'find') : null].filter(Boolean);
  return chips.length ? h('div', { class: 'fo-shown' }, h('span', { role: 'status' }, h('b', null, `${n} of ${all}`), ' players'), h('div', { class: 'fo-narrow' }, chips, button('Reset filters', () => { set({ decide: '', pos: '', who: '', find: '' }); $('[data-fk="fo-manage"]')?.focus(); }, { variant: 'sm', fk: 'pb-reset' }))) : null;
}
