// Every recorded move of the season in one list, the same on Front Office › Activity & History and on League › Transactions. One line for each entry, newest first, with the
// charges on this season's cap among them. "Details" opens what is behind a line: both sides of a trade, how a charge was worked out, a contract before and after.
// Front Office starts with the owner's own team and League with every team; nothing else differs. It is read-only: nothing here makes a move.
import { h } from '../../lib/dom.js';
import { timeLabel, plural } from '../../format/index.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { easternDay, allTeams, dayLabel } from '../../data/cap_team.js';
import { movesOf } from '../../data/league_season.js';
import { weekOneDay } from '../../data/cap_cut.js';
import { day } from '../../data/planner.js';
import { playerIndex, playerName } from '../../data/player_index.js';
import { liveRead, heldRead } from '../kit/act.js';
import { ownersIn } from '../league/move_owners.js';
import { pickLabel, seenBy, unknownContracts } from '../standings/move_words.js';
import { adjustmentWords, listedFor, lastBooks } from '../front_office/adjustments_tab.js';
import { ActionTag, actionKey } from '../front_office/action_tag.js';
import { contractLog, contractMoves, contractWords, contractLine, logArgs, logNote, CONTRACT_KINDS } from '../front_office/contract_log_view.js';
import { NameLink, button, select, small, usd } from '../front_office/desk.js';
import { openTrade, openCharge, openDetails, CutBody } from '../front_office/entry_details.js';

const STEP = 50, WEEK = 7 * 86400;
const GROUPS = [['Player moves', { trade: 'Trades', freeAgent: 'Adds and drops', blindBid: 'Waiver bids', freeAgentAuction: 'Auction', expiredRookieAuction: 'Rookie auction', draft: 'Rookie Draft', ir: 'Injured reserve', taxi: 'Taxi squad', commissioner: 'League office' }], ['Contract moves', { extension: 'Extensions', restructure: 'Restructures', tag: 'Tags', mym: 'MYMs', myac: 'Auction contracts' }], ['Cap charges', { 'Cut Penalty': 'Cut penalties', 'Traded Salary': 'Traded salary', 'FA Auction Fine': 'Fines', Rounding: 'Rounding', Other: 'Other' }]];
const NAMES = Object.assign({}, ...GROUPS.map((g) => g[1])), ONE = { trade: 'Trade', freeAgent: 'Add or drop', blindBid: 'Waiver bid', freeAgentAuction: 'Auction', expiredRookieAuction: 'Rookie auction', draft: 'Rookie Draft', ir: 'Injured reserve', taxi: 'Taxi squad', commissioner: 'League office', 'Cut Penalty': 'Cut penalty', 'FA Auction Fine': 'Fine', ...CONTRACT_KINDS };
const STATUS = [['', 'Any status'], ['stands', 'Standing'], ['undone', 'Undone']], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** What a list starts as. team: a franchise id, '' for every team, or 'o:' and an owner's id. */
export const startMoves = (team = '') => ({ team, types: [], dates: 'all', from: '', to: '', query: '', status: '', shown: STEP, open: false });
/** What the list needs from a page that has no Front Office desk. */
export function movesContext(snapshot, me) {
  const index = playerIndex(snapshot), names = new Map(SIM_FRANCHISES.map((f) => [f.id, f.name])), teams = allTeams(snapshot, SIM_FRANCHISES.map((f) => f.id));
  return { snapshot, me, now: Math.round(teams[0].asOf * 1000), team: teams[0], next: teams[0].season + 1, teamOf: (id) => names.get(id) ?? 'Another team', player: (id) => index?.byId.get(id) ?? null, nameOf: (id, was) => { const p = index?.byId.get(id); return p ? playerName(p) : was ?? 'Name not listed'; } };
}
/**
 * d: the desk, or movesContext. view: the choices, kept by the page and changed here. home: what Clear goes back to. history: the seasons with who owned each team, for choosing by owner.
 * -> { node, note }   note: where the entries come from and what is missing
 */
export function MoveList(d, { view: v, home = '', history = null, save = () => {}, words = [] }) {
  const t = d.snapshot.transactions, names = new Map([...t.players, ...(d.snapshot.leagueYear?.transactions?.players ?? [])].map((p) => [p.playerId, p.name])), { season } = d.team, today = easternDay(d.now / 1000),
    last = lastBooks(d), desks = last ? [d, last] : [d], fresh = new Set(d.snapshot.leagueYear?.transactions?.rows ?? []), rows0 = movesOf(d.snapshot) ?? t.rows,   // after contracts roll over, last season's moves and charges stay in the list
    played = last && weekOneDay(season) > today ? last.team.season : season, begins = weekOneDay(played), knownIn = new Map(desks.map((at) => [at, playerIndex(at.snapshot)?.byId ?? new Map()]));
  const owners = history ? ownersIn(history, d.snapshot.season) : [], ownerOf = (value) => owners.find((o) => `o:${o.id}` === value) ?? null;
  if (v.team.startsWith('o:') && !ownerOf(v.team)) v.team = home;
  /** The team the list is read for, or '' for every team. */
  const teamNow = () => (v.team.startsWith('o:') ? ownerOf(v.team).franchiseId : v.team);
  // MFL's own list of charges when it can be read, otherwise the one kept with this version, for each team whose entries still add up to MFL's total
  const books = desks.map((at) => { const lists = allTeams(at.snapshot, SIM_FRANCHISES.map((f) => f.id)).map((x) => ({ id: x.franchiseId, list: listedFor(at.snapshot, x.franchiseId, x.cap.adjustments) })), itemsOf = new Map(lists.map((x) => [x.id, x.list?.items ?? []])); return { d: at, season: at.team.season, lists, itemsOf, entriesOf: (id) => lists.find((x) => x.id === id)?.list?.items ?? null }; });
  const { lists } = books[0], without = lists.filter((x) => !x.list).length, bookOf = (r) => r.book ?? (books[1] && !fresh.has(r) ? books[1] : books[0]);
  const charges = books.flatMap((book) => book.lists.flatMap(({ id, list }) => (list?.items ?? []).filter((r) => r.posted).map((r) => ({ at: Date.parse(`${r.posted}T17:00:00Z`) / 1000, kind: r.category, franchiseId: id, charge: r, book, added: [], removed: [], players: [r.playerName ?? ''] }))));
  const who = (ref) => d.nameOf(ref.slice(1), names.get(ref.slice(1)) ?? 'Name not listed'), what = (ref) => (ref[0] === 'p' ? NameLink(d, ref.slice(1), who(ref)) : ref[0] === 'm' ? `${usd(Number(ref.slice(1)))} in traded salary` : pickLabel(ref)), listed = (refs) => refs.map((r, i) => [i ? ', ' : '', what(r)]);
  let log = null, events = [];
  const gather = () => { log = contractLog(d); const older = last && contractLog(d, last.team.season); events = [...rows0, ...charges, ...(log ? contractMoves(log) : []), ...(older ? contractMoves(older) : [])].sort((a, b) => b.at - a.at); }; gather();
  /** What happened, in one line. Each part keeps to itself, so a line breaks between them and not inside a name. */
  function said(r) {
    if (r.contract) return contractLine(d, r.contract, r.log, what(r.added[0]));
    if (r.charge) return [h('span', null, r.charge.playerId && r.charge.playerName ? NameLink(d, r.charge.playerId, r.charge.playerName) : r.charge.detail?.with ? `Trade with ${d.teamOf(r.charge.detail.with)}` : adjustmentWords(r.charge)), h('span', null, `${usd(Math.abs(r.charge.amount))} ${r.charge.amount < 0 ? 'credit' : 'charge'} on the ${r.book.season} cap`)];
    const by = r.byCommissioner && r.kind !== 'commissioner' ? small('Entered by the commissioner') : null, part = (label, refs, end = null) => (refs.length ? h('span', null, label, ' ', listed(refs), end) : null);
    if (r.kind === 'trade') return [h('span', null, 'With ', d.teamOf(r.partnerId)), part('Got', r.added) ?? h('span', null, 'Got: nothing recorded'), part('Sent', r.removed) ?? h('span', null, 'Sent: nothing recorded'), by];
    const [plus, minus] = { ir: ['Put on injured reserve:', 'Taken off:'], taxi: ['Sent down:', 'Moved up:'], draft: ['Drafted', null], commissioner: ['Added', 'Removed'] }[r.kind] ?? [/Auction/.test(r.kind) ? 'Won' : 'Added', 'Dropped'], amount = r.amount == null ? null : ` for ${usd(r.amount)}`;
    return [part(plus, r.added, [amount, r.kind === 'draft' && r.removed[0] ? small(` ${pickLabel(r.removed[0])}`) : null]), minus ? part(minus, r.removed) : null, unknownContracts(r, knownIn.get(bookOf(r).d)).length ? small('Contract details unavailable') : null, by];
  }
  /** What a line's Details opens, or null when the line already says everything. */
  function behind(r) {
    if (r.kind === 'trade') return (e) => openTrade(bookOf(r).d, r, bookOf(r).season, e.currentTarget, bookOf(r).entriesOf);
    if (r.charge) return (e) => openCharge(r.book.d, { team: r.franchiseId, r: r.charge, season: r.book.season, items: r.book.itemsOf.get(r.franchiseId), entriesOf: r.book.entriesOf }, e.currentTarget);
    if (r.contract) return (e) => openDetails({ title: `${CONTRACT_KINDS[r.kind] ?? 'Contract move'}, ${dayLabel(easternDay(r.at))}`, opener: e.currentTarget, body: [h('p', { class: 'ed-note' }, d.teamOf(r.franchiseId), r.contract.void ? '. Undone.' : ''), contractWords(d, r.contract, r.log, what(r.added[0]))] });
    const gone = r.kind === 'freeAgent' || r.kind === 'blindBid' ? r.removed.flatMap((x) => books.flatMap((book) => (book.itemsOf.get(r.franchiseId) ?? []).filter((c) => c.category === 'Cut Penalty' && `p${c.playerId}` === x && c.cutDate === easternDay(r.at)).map((c) => [c, book]))) : [];
    return gone.length ? (e) => openDetails({ title: `${gone[0][0].playerName}, cut ${dayLabel(gone[0][0].cutDate)}`, opener: e.currentTarget, body: gone.flatMap(([c, book]) => CutBody(book.d, c, book.season)) }) : null;
  }
  const text = (r) => [...[...r.added, ...r.removed].map((x) => (x[0] === 'p' ? who(x) : x[0] === 'm' ? '' : pickLabel(x))), ...(r.players ?? []), ...[r.franchiseId, r.partnerId].filter((id) => id && id !== teamNow()).map((id) => d.teamOf(id))].join(' ').toLowerCase();
  function inDates() {
    if (v.dates === '7' || v.dates === '30') { const from = d.now / 1000 - (v.dates === '7' ? WEEK : 30 * 86400); return (r) => r.at >= from; }
    if (v.dates === 'week1') return (r) => easternDay(r.at) >= begins; if (v.dates === 'pick') return (r) => (!v.from || easternDay(r.at) >= v.from) && (!v.to || easternDay(r.at) <= v.to);
    return /^m\d{4}-\d\d$/.test(v.dates) ? (r) => easternDay(r.at).startsWith(v.dates.slice(1)) : () => true;
  }
  const months = [...new Set(events.map((r) => easternDay(r.at).slice(0, 7)).filter((x) => desks.some((at) => x.startsWith(String(at.team.season)))))].sort().reverse(), monthWords = (x) => `${MONTHS[Number(x.slice(5)) - 1]}${last ? ` ${x.slice(0, 4)}` : ''}`;
  const DATES = [['all', 'All dates'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['week1', `Since Week 1${last ? ` of ${played}` : ''}`], ...months.map((m) => [`m${m}`, monthWords(m)]), ['pick', 'Choose dates…']]; if (!DATES.some(([k]) => k === v.dates)) v.dates = 'all';

  const list = h('div', { class: 'mv-list' }), shown = h('div', { class: 'fo-shown mv-shown' }), types = h('div', { class: 'fo-menu-box mv-types', role: 'group', 'aria-label': 'Types to show' }), summary = h('summary', { class: 'ubtn', id: 'fo-activity-type' }), bar = h('div', { class: 'tbar mv-bar' });
  const change = (more) => { Object.assign(v, { shown: STEP }, more); draw(); }, setTypes = (on) => change({ types: on });
  const clear = () => { Object.assign(v, startMoves(home), { open: v.open }); fillBar(); draw(); bar.querySelector('#fo-activity-search')?.focus({ preventScroll: true }); };
  function draw() {
    save(v); const team = teamNow(), q = v.query.trim().toLowerCase(), when = inDates();
    const all = events.filter((r) => (!team || r.franchiseId === team || (r.kind === 'trade' && r.partnerId === team)) && when(r) && (!v.status || (v.status === 'undone') === Boolean(r.contract?.void)) && (!q || text(r).includes(q))).map((r) => (r.kind === 'trade' && team ? seenBy(r, team) : r));
    const rows = all.filter((r) => (v.types.length ? v.types.includes(r.kind) : r.kind !== 'commissioner')), count = Object.fromEntries(Object.keys(NAMES).map((k) => [k, all.filter((r) => r.kind === k).length])), office = v.types.length ? 0 : count.commissioner;
    summary.textContent = v.types.length ? (v.types.length === 1 ? NAMES[v.types[0]] : `${v.types.length} types`) : 'Every type';
    const on = types.contains(document.activeElement) ? document.activeElement.dataset.fk : null;   // the list of types is made again, so the one just pressed keeps the keyboard's place
    types.replaceChildren(...GROUPS.map(([label, kinds]) => { const keys = Object.keys(kinds).filter((k) => count[k] || v.types.includes(k)); if (!keys.length) return null; const every = keys.every((k) => v.types.includes(k)); return h('div', null, h('p', null, h('b', null, label), ' ', h('button', { type: 'button', class: 'fo-nm', 'data-fk': `fo-types-${label}`, 'aria-label': `${every ? 'None' : 'All'}: ${label}`, on: { click: () => setTypes(every ? v.types.filter((k) => !keys.includes(k)) : [...new Set([...v.types, ...keys])]) } }, every ? 'None' : 'All')), ...keys.map((k) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', 'data-fk': `fo-type-${k}`, checked: v.types.includes(k), on: { change: (e) => { const on = e.target.checked; setTypes(on ? [...v.types, k] : v.types.filter((z) => z !== k)); } } }), h('span', null, kinds[k], small(` ${count[k] ? count[k] : 'none'}`))))); }).filter(Boolean));
    if (on) types.querySelector(`[data-fk="${on}"]`)?.focus({ preventScroll: true });
    const reset = (id, value) => { const node = bar.querySelector(`#${id}`); if (node) node.value = value; };
    const off = [...v.types.map((k) => [NAMES[k], () => setTypes(v.types.filter((z) => z !== k))]), ...(v.dates === 'all' ? [] : [[v.dates === 'pick' ? `${v.from ? day(v.from) : 'Start'} to ${v.to ? day(v.to) : 'today'}` : DATES.find((x) => x[0] === v.dates)?.[1] ?? 'Dates', () => { change({ dates: 'all' }); reset('fo-activity-dates', 'all'); dates.hidden = true; }]]), ...(v.status ? [[STATUS.find((x) => x[0] === v.status)[1], () => { change({ status: '' }); reset('fo-activity-status', ''); }]] : []), ...(q ? [[`“${v.query.trim()}”`, () => { change({ query: '' }); reset('fo-activity-search', ''); }]] : [])];
    shown.replaceChildren(h('span', { role: 'status' }, h('b', null, rows.length ? `${rows.length.toLocaleString('en-US')} ${rows.length === 1 ? 'entry' : 'entries'}` : 'No entries match these filters'), rows.length ? ', newest first' : ''), ...off.map(([label, run]) => h('button', { type: 'button', class: 'fo-take', 'aria-label': `Take off: ${label}`, on: { click: run } }, label, h('span', { 'aria-hidden': 'true' }, '×'))),
      ...(off.length || v.team !== home ? [button('Clear filters', clear, { variant: 'sm', fk: 'mv-clear' })] : []), ...(office ? [h('span', null, `${plural(office, 'league office entry', 'league office entries')} left out: mostly a player removed and put straight back. `, h('button', { type: 'button', class: 'fo-nm', 'data-fk': 'mv-office', on: { click: () => setTypes(['commissioner']) } }, 'Show'))] : []));
    let last = null; const cells = (r) => { const on = easternDay(r.at), first = on !== last; last = on; const open = behind(r), gone = Boolean(r.contract?.void);
      return h('tr', { class: `${first ? 'is-first' : ''}${gone ? ' is-undone' : ''}`.trim() || null }, h('th', { scope: 'row', class: 'mv-day' }, first ? dayLabel(on) : h('span', { class: 'sr-only' }, dayLabel(on))), h('td', { class: 'mv-time' }, r.charge || r.contract?.more?.noTime ? small('Time not kept') : timeLabel(r.at * 1000)), team ? null : h('td', { class: 'mv-team' }, d.teamOf(r.franchiseId)),
        h('td', { class: 'mv-type' }, r.contract && !gone && actionKey(r.kind) ? ActionTag(r.kind, 'done', ONE[r.kind]) : ONE[r.kind] ?? NAMES[r.kind] ?? 'Move'), h('td', { class: 'mv-what' }, gone ? h('span', { class: 'fo-tag is-off' }, 'Undone') : null, [said(r)].flat().filter(Boolean).flatMap((x) => [x, ' '])), h('td', { class: 'mv-more' }, open ? h('button', { type: 'button', class: 'fo-nm', 'aria-label': `Details: ${ONE[r.kind] ?? 'Move'}, ${dayLabel(on)}`, on: { click: open } }, 'Details') : null)); };
    list.replaceChildren(...(rows.length ? [h('table', { class: `mv-t${team ? '' : ' has-team'}` }, h('caption', { class: 'sr-only' }, 'Recorded moves, newest first'), h('thead', null, h('tr', null, ['Day', 'Time', ...(team ? [] : ['Team']), 'Type', 'What happened'].map((x) => h('th', { scope: 'col' }, x)), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'More about it')))), h('tbody', null, rows.slice(0, v.shown).map(cells)))] : []),
      ...(rows.length > v.shown ? [button(`Show ${Math.min(STEP, rows.length - v.shown)} more`, () => { const at = v.shown; v.shown += STEP; draw(); list.querySelectorAll('tbody tr')[at]?.querySelector('button')?.focus({ preventScroll: true }); }, { fk: 'mv-more' })] : []));
  }
  const first = `${last?.team.season ?? season}-01-01`, pick = (label, key) => h('label', { class: 'fo-inline' }, `${label} `, h('input', { class: 'field', type: 'date', id: `fo-activity-${key}`, min: first, max: today, value: v[key], on: { change: (e) => change({ [key]: e.target.value }) } }));
  let dates = null;
  function fillBar() {
    dates = h('span', { class: 'mv-dates', hidden: v.dates !== 'pick' || null }, pick('From', 'from'), pick('To', 'to'));
    const teams = h('select', { class: 'field', id: 'fo-activity-team', 'aria-label': owners.length ? 'Franchise or owner' : 'Franchise', on: { change: (e) => change({ team: e.target.value }) } }, h('option', { value: '', selected: v.team === '' || null }, 'Every team'), SIM_FRANCHISES.map((f) => h('option', { value: f.id, selected: v.team === f.id || null }, f.name)), owners.length ? h('optgroup', { label: `Owner in ${d.snapshot.season}` }, owners.map((o) => h('option', { value: `o:${o.id}`, selected: v.team === `o:${o.id}` || null }, o.label))) : null);
    bar.classList.toggle('is-open', v.open);
    bar.replaceChildren(h('input', { class: 'field', type: 'search', id: 'fo-activity-search', placeholder: 'Find a player, pick or team', 'aria-label': 'Find a player, a pick or a team in the moves', value: v.query, on: { input: (e) => change({ query: e.target.value }) } }), teams, menu,
      select('fo-activity-dates', 'Dates', DATES, v.dates, (k) => { change({ dates: k }); dates.hidden = k !== 'pick'; }), select('fo-activity-status', 'Status', STATUS, v.status, (k) => change({ status: k })), dates,
      button('More filters', (e) => { v.open = !v.open; e.currentTarget.setAttribute('aria-expanded', String(v.open)); bar.classList.toggle('is-open', v.open); }, { variant: 'fo-more-filters', expanded: v.open, fk: 'fo-filters' }));
  }
  const menu = h('details', { class: 'fo-menu', on: { keydown: (e) => { if (e.key === 'Escape' && menu.open) { e.stopPropagation(); menu.open = false; summary.focus(); } } } }, summary, types);
  const shut = (e) => { if (!menu.isConnected) return document.removeEventListener('pointerdown', shut); if (menu.open && !menu.contains(e.target)) menu.open = false; };
  if (typeof document !== 'undefined' && document.addEventListener) menu.addEventListener?.('toggle', () => { if (menu.open) document.addEventListener('pointerdown', shut); else document.removeEventListener('pointerdown', shut); });
  fillBar(); draw();
  const note = h('p', { class: 'muted cap' }), notes = () => { note.textContent = [logNote(d, log), without ? `Cap charges are missing for ${without === lists.length ? 'every team' : without === 1 ? 'one team' : `${without} teams`}: the entries aren’t available here or don’t add up to MFL’s total.` : '', ...words].filter(Boolean).join(' '); }; notes();
  // the league's own contract record, when this copy can ask for it
  if (last) { const more = logArgs(d, last.team.season), was = heldRead('contractLog', more)?.data ?? null; liveRead('contractLog', more).then((r) => { if (r?.data && r.data !== was && list.isConnected) { gather(); draw(); } }); }
  const args = logArgs(d), had = heldRead('contractLog', args)?.data ?? null; liveRead('contractLog', args).then((r) => { if (r?.data && r.data !== had && list.isConnected) { gather(); draw(); notes(); } });
  return { node: h('div', { class: 'mv' }, bar, shown, list), note };
}
