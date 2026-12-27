// Activity & History: every recorded move this season, for one team or all of them, with the charges on this season's cap among them. Newest first, by day.
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { timeLabel } from '../../format/index.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { easternDay, allTeams } from '../../data/cap_team.js';
import { weekOneDay } from '../../data/cap_cut.js';
import { day } from '../../data/planner.js';
import { pickLabel, seenBy } from '../standings/transactions_verified.js';
import { adjustmentWords, listedFor } from './adjustments_tab.js';
import { ActionTag, actionKey } from './action_tag.js';
import { contractLog, contractMoves, contractWords, logNote, CONTRACT_KINDS } from './contract_log_view.js';
import { liveRead, heldRead } from '../kit/act.js';
import { NameLink, button, select, small, usd } from './desk.js';

const STEP = 50, WEEK = 7 * 86400;
const GROUPS = [['Player moves', { trade: 'Trades', freeAgent: 'Adds and drops', blindBid: 'Waiver bids', freeAgentAuction: 'Auction', expiredRookieAuction: 'Rookie auction', draft: 'Rookie Draft', ir: 'Injured reserve', taxi: 'Taxi squad', commissioner: 'League office' }], ['Contract moves', { extension: 'Extensions', restructure: 'Restructures', tag: 'Tags', mym: 'MYMs', myac: 'Auction contracts' }], ['Cap charges', { 'Cut Penalty': 'Cut penalties', 'Traded Salary': 'Traded salary', 'FA Auction Fine': 'Fines', Rounding: 'Rounding', Other: 'Other' }]];
const NAMES = Object.assign({}, ...GROUPS.map((g) => g[1])), ONE = { trade: 'Trade', freeAgent: 'Add or drop', blindBid: 'Waiver bid', freeAgentAuction: 'Auction', expiredRookieAuction: 'Rookie auction', draft: 'Rookie Draft', ir: 'Injured reserve', taxi: 'Taxi squad', commissioner: 'League office', 'Cut Penalty': 'Cut penalty', 'FA Auction Fine': 'Fine', ...CONTRACT_KINDS };
export const MOVE_KINDS = Object.freeze(Object.keys(CONTRACT_KINDS));
const fresh = (d) => ({ team: d.me, types: [], dates: 'all', from: '', to: '', query: '', shown: STEP, undone: false, open: false, picking: false });

export function ActivityTab(d) {
  const t = d.snapshot.transactions; if (!t) return [StatePanel({ kind: 'unavailable', title: 'This season’s moves aren’t available right now' })];
  const v = (d.view.activity ??= fresh(d)), names = new Map(t.players.map((p) => [p.playerId, p.name])), { season } = d.team, today = easternDay(d.now / 1000), begins = weekOneDay(season);
  // MFL's own list when it can be read, otherwise the one kept with this version, for each team whose entries still add up to MFL's total
  const listed_ = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).map((x) => listedFor(d.snapshot, x.franchiseId, x.cap.adjustments)), without = listed_.filter((x) => !x).length;
  const charges = listed_.filter(Boolean).flatMap((x) => x.items.map((r) => ({ at: r.posted ? Date.parse(`${r.posted}T17:00:00Z`) / 1000 : null, kind: r.category, franchiseId: x.franchiseId, charge: r, added: [], removed: [], players: [r.playerName] })).filter((r) => r.at));
  const log = contractLog(d), events = [...t.rows, ...charges, ...(log ? contractMoves(log) : [])].sort((a, b) => b.at - a.at), who = (ref) => names.get(ref.slice(1)) ?? d.nameOf(ref.slice(1));
  const what = (ref) => (ref[0] === 'p' ? NameLink(d, ref.slice(1), who(ref)) : ref[0] === 'm' ? `${usd(Number(ref.slice(1)))} in traded salary` : pickLabel(ref)), listed = (refs, none = 'nothing') => (refs.length ? refs.map((r, i) => [i ? ', ' : '', what(r)]) : none);
  const said = (r) => { if (r.contract) return contractWords(d, r.contract, log, what(r.added[0])); if (r.charge) return [adjustmentWords(r.charge), small(` ${usd(r.charge.amount)} on the ${season} cap`)]; const line = (label, refs) => (refs.length ? h('div', null, label, ' ', listed(refs)) : null);
    if (r.kind === 'trade') return [h('div', null, h('b', null, d.teamOf(r.franchiseId)), ' got ', listed(r.added)), h('div', null, h('b', null, d.teamOf(r.partnerId)), ' got ', listed(r.removed))];
    const [plus, minus] = { ir: ['Put on injured reserve:', 'Taken off:'], taxi: ['Sent down:', 'Moved up:'], draft: ['Drafted', null] }[r.kind] ?? [/Auction/.test(r.kind) ? 'Won' : 'Added', 'Dropped'], amount = r.amount == null ? null : ` for ${usd(r.amount)}`;
    return [r.added.length ? h('div', null, plus, ' ', listed(r.added), amount, r.kind === 'draft' && r.removed[0] ? small(` ${pickLabel(r.removed[0])}`) : null) : null, minus ? line(minus, r.removed) : null, r.byCommissioner && r.kind !== 'commissioner' ? small('Entered by the commissioner') : null]; };
  const list = h('div', { class: 'fo-events' }), chips = h('div', { class: 'fo-row fo-on' }), types = h('div', { class: 'fo-menu-box', role: 'group', 'aria-label': 'Types to show' }), summary = h('summary', { class: 'ubtn', id: 'fo-activity-type' });
  const text = (r) => [...r.added, ...r.removed].filter((x) => x[0] === 'p').map(who).concat(r.players ?? []).join(' ').toLowerCase();
  const inDates = () => { if (v.dates === '7' || v.dates === '30') { const from = d.now / 1000 - (v.dates === '7' ? WEEK : 30 * 86400); return (r) => r.at >= from; } if (v.dates === 'week1') return (r) => easternDay(r.at) >= begins; if (v.dates === 'pick') return (r) => (!v.from || easternDay(r.at) >= v.from) && (!v.to || easternDay(r.at) <= v.to); return () => true; };
  const change = (more) => { Object.assign(v, { shown: STEP }, more); draw(); }, setTypes = (on) => change({ types: on });
  function draw() {
    const q = v.query.trim().toLowerCase(), when = inDates(), base = events.filter((r) => (v.undone || !r.contract?.void) && (!v.team || r.franchiseId === v.team || (r.kind === 'trade' && r.partnerId === v.team)) && when(r) && (!q || text(r).includes(q))).map((r) => (r.kind === 'trade' && v.team ? seenBy(r, v.team) : r)), rows = base.filter((r) => !v.types.length || v.types.includes(r.kind)), count = {}; for (const r of base) count[r.kind] = 1 + (r.kind in count ? count[r.kind] : 0);
    summary.textContent = v.types.length ? (v.types.length === 1 ? NAMES[v.types[0]] : `${v.types.length} types`) : 'Every type';
    types.replaceChildren(...GROUPS.flatMap(([label, kinds]) => { const keys = Object.keys(kinds).filter((k) => count[k] || v.types.includes(k)); if (!keys.length) return []; const every = keys.every((k) => v.types.includes(k)); return [h('b', null, label, ' ', h('button', { type: 'button', class: 'fo-nm', 'data-fk': `fo-types-${label}`, 'aria-label': `${every ? 'None' : 'All'}: ${label}`, on: { click: () => setTypes(every ? v.types.filter((k) => !keys.includes(k)) : [...new Set([...v.types, ...keys])]) } }, every ? 'None' : 'All')), ...keys.map((k) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: v.types.includes(k), on: { change: (e) => { const on = e.target.checked; setTypes(on ? [...v.types, k] : v.types.filter((z) => z !== k)); } } }), h('span', null, kinds[k], small(` ${count[k] ? count[k] : 'none'}`))))]; }));
    const off = [...v.types.map((k) => [NAMES[k], () => setTypes(v.types.filter((z) => z !== k))]), ...(v.dates === 'all' ? [] : [[v.dates === 'pick' ? `${v.from ? day(v.from) : 'Start'} to ${v.to ? day(v.to) : 'today'}` : DATES.find((x) => x[0] === v.dates)[1], () => { v.dates = 'all'; d.draw(); }]]), ...(q ? [[`“${v.query.trim()}”`, () => { v.query = ''; d.draw(); }]] : [])];
    const only = MOVE_KINDS.length === v.types.length && MOVE_KINDS.every((k) => v.types.includes(k));
    chips.replaceChildren(...(log && !only ? [button('Contract moves only', () => setTypes([...MOVE_KINDS]), { variant: 'sm', fk: 'fo-contract-moves' })] : []), ...off.map(([label, run]) => button(`${label} ×`, run, { name: `Take off: ${label}`, variant: 'sm' })), ...(off.length || v.team !== d.me ? [button('Clear filters', () => { d.view.activity = fresh(d); d.draw(); }, { variant: 'sm' })] : []), h('span', { role: 'status', class: 'muted' }, `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}, newest first`));
    let last = null; const out = [];
    for (const r of rows.slice(0, v.shown)) { const on = day(easternDay(r.at)); if (on !== last) { out.push(h('h3', null, on)); last = on; } out.push(h('div', { class: 'fo-event' }, h('div', null, r.contract && !r.contract.void && actionKey(r.kind) ? h('span', null, ActionTag(r.kind, 'done')) : h('b', null, ONE[r.kind] ?? NAMES[r.kind] ?? 'Move'), small(r.charge || r.contract?.more?.noTime ? (v.team ? '' : d.teamOf(r.franchiseId)) : v.team ? timeLabel(r.at * 1000) : `${d.teamOf(r.franchiseId)}, ${timeLabel(r.at * 1000)}`)), h('div', null, said(r)))); }
    list.replaceChildren(...(out.length ? out : [h('p', { class: 'muted' }, 'Nothing matches.')]), ...(rows.length > v.shown ? [button(`Show ${Math.min(STEP, rows.length - v.shown)} more`, () => { const at = v.shown; v.shown += STEP; draw(); list.querySelectorAll('.fo-event')[at]?.querySelector('button')?.focus({ preventScroll: true }); })] : []));
  }
  if (!d.view.askedLog) { d.view.askedLog = true; const had = heldRead('contractLog')?.data ?? null; liveRead('contractLog').then((r) => { if (r?.data && r.data !== had) d.draw(); }); }
  const DATES = [['all', `All of ${season}`], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['week1', 'Since Week 1'], ['pick', 'Choose dates…']], first = `${season}-01-01`, pick = (label, key) => h('label', { class: 'fo-inline' }, `${label} `, h('input', { class: 'field', type: 'date', id: `fo-activity-${key}`, min: first, max: today, value: v[key], on: { change: (e) => change({ [key]: e.target.value }) } }));
  const gone = events.filter((r) => r.contract?.void).length;
  const on = (v.team === d.me ? 0 : 1) + v.types.length + (v.dates === 'all' ? 0 : 1);
  draw();
  return [h('div', { class: `fo-filters${v.open ? ' is-open' : ''}` }, h('input', { class: 'field', type: 'search', id: 'fo-activity-search', placeholder: 'Find a player', 'aria-label': 'Find a player in the moves', value: v.query, on: { input: (e) => change({ query: e.target.value }) } }),
    button(`Filters${on ? ` (${on})` : ''}`, (e) => { v.open = !v.open; e.currentTarget.setAttribute('aria-expanded', String(v.open)); e.currentTarget.parentElement.classList.toggle('is-open', v.open); }, { variant: 'fo-more-filters', expanded: v.open, fk: 'fo-filters' }),
    select('fo-activity-team', 'Team', [['', 'Every team'], ...SIM_FRANCHISES.map((f) => [f.id, f.name])], v.team, (f) => { v.team = f; v.shown = STEP; d.draw(); }), h('details', { class: 'fo-menu', open: v.picking || null, on: { toggle: (e) => { v.picking = e.target.open; } } }, summary, types), select('fo-activity-dates', 'Dates', DATES, v.dates, (k) => { v.dates = k; v.shown = STEP; d.draw(); }), v.dates === 'pick' ? [pick('From', 'from'), pick('To', 'to')] : null,
    gone ? h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', id: 'fo-activity-undone', checked: v.undone, on: { change: (e) => change({ undone: e.target.checked }) } }), h('span', null, `Show ${gone} undone`)) : null),
  chips, list, h('p', { class: 'muted' }, logNote(d, log), without ? ` Cap charges are missing for ${without === listed_.length ? 'every team' : without === 1 ? 'one team' : `${without} teams`}: the entries aren’t available here or don’t add up to MFL’s total.` : '')];
}
