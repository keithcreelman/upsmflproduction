// The contracts table: this team's roster, and every contract in the league. One list of columns, ready-made views of it, and views an owner names and keeps.
// Columns give way one at a time when the page has no room for them, and the page says which. Salaries open his Contract section.
import {weeksText} from '../standings/as_of.js';
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { personal } from '../../core/whose.js';
import { DataTable, joinGroups } from '../table/table.js';
import { GROUPS, allTeams, RULES, canTag, cutEffect } from '../../data/cap_team.js';
import { contractStartWeeks, SEASON_WEEKS } from '../../data/cap_cut.js';
import { commitments } from '../../data/cap_adjustments.js';
import { usedWords } from '../../data/taxi_rule.js';
import { matchesPlayer } from '../../data/player_index.js';
import { payFacts, bioOf } from '../../data/player_stats.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { POSITIONS, amountOrUnknown, moneyCompact, plural } from '../../format/index.js';
import { openPlayerProfile } from '../player/profile.js';
import { PlayerButton, WeekStrip } from '../player/parts.js';
import { PhotosOption, toggles } from '../player/browse.js';
import { ask, dataOf } from '../player/facts.js';
import { askLeague } from '../kit/act.js';
import { shortMoney, money, none, Chip } from './parts.js';
import { cutState, oldPrices } from './price_state.js';
import { sectionHref } from '../kit/kit.js';
import { ActionTag, ActionKey, actionKey } from './action_tag.js';
import { actionsOf, stageOf } from './action_states.js';
import { contractLog } from './contract_log_view.js';
import { weekFacts, matchColumns, weekGroup, MatchupDetail, MatchupSource, HowRanksDid } from './matchup_view.js';
import { listingText } from '../../data/injury_list.js';
import { shortOne, windowsOf, brief, button, select, small, usd, Choice, CAP } from './desk.js';

const SPOT = { active: 'Active', ir: 'IR', taxi: 'Taxi' }, num = (v, n = 1) => (v == null ? none('None') : v.toFixed(n));
const SETS = {
  roster: { 'Roster Overview': null, 'Matchups & Projections': ['gm', 'pj', 'mu', 'ga', 'foe', 'ppg', 'l4', 'l4s', 'pr', 'ah', 'po'], Contracts: ['type', 'y0', 'y1', 'y2', 'end', 'cut', 'cnet', 'cend', 'win', 'gtd', 'ern', 'tcv', 'aav', 'srk'], Performance: ['pts', 'pr', 'ppg', 'l4', 'pj', 'nx', 'y0', 'end', 'eff', 'age'], 'Off-season': ['y1', 'end', 'ppg', 'x1', 'tagv', 'cend', 'win', 'y2', 'pr', 'age'] },
  league: { Usual: null, Contracts: ['own', 'type', 'y0', 'y1', 'y2', 'end', 'cut', 'cnet', 'cend', 'gtd', 'tcv', 'aav', 'srk', 'stat'], Performance: ['own', 'pts', 'pr', 'ppg', 'l4', 'y0', 'eff', 'age'], 'Off-season': ['own', 'y1', 'end', 'ppg', 'x1', 'tagv', 'cend', 'y2', 'age'] } };
/** Where each figure goes when a view is a list on a phone: [place, its short heading there]. The place in the list is set in office.css. */
const PHONE = { 'Roster Overview': { name: ['name'], pj: ['figure', 'Projected'], av: ['under'], nx: ['under'], mu: ['under'], ppg: ['under', 'PPG'], l4: ['under', 'Last 4'], pr: ['under', 'Rank'], y0: ['under', 'This year'], y1: ['under', 'Next year'], win: ['under'] }, 'Matchups & Projections': { name: ['name'], pj: ['figure', 'Projected'], gm: ['under'], mu: ['under'], ga: ['under', 'Gives up'], foe: ['under'], ppg: ['under', 'PPG'], l4: ['under', 'Last 4'], po: ['under'] } };
/** The view a table opens with, the views whose columns stand in the order they are listed, and the ones with a schedule under each row. */
const FIRST = { roster: 'Roster Overview', league: 'Usual' }, AS_LISTED = ['Roster Overview', 'Matchups & Projections'], WEEKLY = 'Matchups & Projections';
// [column, how early it gives way]. 0 always stays.
const USUAL = { roster: [['name', 0], ['av', 0.5], ['ppg', 1], ['l4', 5], ['pr', 3], ['nx', 1], ['mu', 3], ['pj', 2], ['y0', 0], ['y1', 2], ['y2', 6], ['end', 4], ['win', 2]], league: [['name', 0], ['own', 1], ['ppg', 2], ['pr', 3], ['y0', 0], ['y1', 0], ['y2', 2], ['end', 3], ['cut', 1], ['win', 4]] };
const MORE = { roster: ['cut', 'cnet', 'cend', 'calls', 'x1', 'tagv', 'pts', 't12', 'fin', 'l4s', 'ga', 'foe', 'po', 'type', 'stat', 'yl', 'aav', 'srk', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'eff', 'bye', 'age'], league: ['cnet', 'cend', 'x1', 'tagv', 'l4', 'pts', 't12', 'fin', 'pj', 'type', 'stat', 'yl', 'aav', 'srk', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'eff', 'bye', 'age'] };
/** What a column is about, in the order the groups stand: how he plays, what he costs now, what is owed later, what a cut would do, and the rest of the contract. */
const WEEK = ['gm', 'nx', 'pj', 'mu', 'ga'], FOE = ['foe'], AHEAD = ['ah', 'po'], PLAY = ['pts', 'ppg', 'l4', 'l4s', 'pr', 't12', 'fin', 'eff', 'bye', 'age'], NOW = ['y0', 'pcap', 'epw', 'srk', 'stat', 'calls'], LATER = ['y1', 'y2', 'end', 'yl', 'x1', 'tagv'], ACTS = ['win'], CUTS = ['cut', 'cnet', 'cend'], TERMS = ['type', 'aav', 'tcv', 'gtd', 'ern'];
const BLOCKS = [[], PLAY, WEEK, FOE, AHEAD, NOW, LATER, ACTS, CUTS, TERMS], kindOf = (c) => Math.max(0, BLOCKS.findIndex((b) => b.includes(c)));
const groupsOf = (season, week) => [null, { key: 'play', label: 'Form' }, { key: 'week', label: week }, { key: 'foe', label: 'The other team', short: 'Opponent' }, { key: 'ahead', label: 'What is ahead', short: 'Ahead' }, { key: 'now', label: `${season} cost` }, { key: 'later', label: `${season + 1} and later`, short: `${season + 1}+` }, { key: 'acts', label: 'What you can do', short: 'Actions' }, { key: 'cuts', label: 'If he is cut', short: 'If cut' }, { key: 'terms', label: 'Contract terms', short: 'Terms' }];
const mine = personal(store), own = (kind) => { const v = mine.get(`office.sets.${kind}`, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const setsOf = (kind) => ({ ...SETS[kind], ...own(kind) });

/** Everything a table is set to, for this visit. The chosen set is kept in this browser. */
const viewOf = (d, kind) => Object.assign(d.view.tables[kind] ??= { pos: 'all', who: 'all', query: '', sort: null, collapsed: new Set(), open: false, choosing: false }, { on: mine.get(`office.columns.${kind}`, null), set: Object.hasOwn(setsOf(kind), mine.get(`office.set.${kind}`, '')) ? mine.get(`office.set.${kind}`, '') : FIRST[kind] });
function chosen(kind, v) {
  const all = setsOf(kind), named = !v.on && all[v.set]; if (named) { const first = named.filter((c) => !['own', 'type', 'win'].includes(c)), weekly = v.set === WEEKLY && kind === 'roster'; if (weekly) return [['name', 0], ...named.map((c) => [c, { gm: 0, pj: 0, mu: 1, ppg: 2, foe: 3, po: 4, l4: 5, ga: 6, ah: 7, l4s: 8, pr: 9 }[c]])]; return [['name', 0], ...named.map((c, i) => [c, first.indexOf(c) > -1 && first.indexOf(c) < 2 ? 0 : i + 1])]; }
  const usual = USUAL[kind], list = [...usual, ...MORE[kind].map((c) => [c, 8])];
  return v.on ? list.filter(([c, p]) => p === 0 || v.on.includes(c)) : usual;
}

function columnsFor(d, ids, onNews, { week = weekFacts(d, onNews), isOpen = () => false, openRow = () => {}, status = false } = {}) {
  const { season } = d.team, { index, snapshot } = d, weeks = snapshot.transactions ? contractStartWeeks(snapshot.transactions.rows, season) : null, open = (r, node, tab) => openPlayerProfile(r.id, node, { snapshot, ...(tab ? { tab } : {}) });
  const x = (r) => d.terms(r.id), pay = new Map(), paid = (r) => { if (!r.player) return null; if (!pay.has(r.id)) pay.set(r.id, payFacts(index, r.player)); return pay.get(r.id); };
  const perWeek = (r) => (r.contract && weeks ? r.contract.currentSalary / (SEASON_WEEKS + 1 - (weeks.get(r.id) ?? 1)) : null);
  let log = null; const made = (r) => { log ??= contractLog(d)?.rows ?? []; return log.filter((m) => m.player === r.id && m.team === r.franchiseId && !m.void && actionKey(m.kind)); };
  const todo = new Map(), acts = (r) => { if (!todo.has(r.id)) { const list = actionsOf(d, r).filter((a) => stageOf(a)); todo.set(r.id, list.sort((a, b) => STAND.indexOf(a.st) - STAND.indexOf(b.st) || (a.to ?? 9e15) - (b.to ?? 9e15))); } return todo.get(r.id); };
  // birth dates come in one read for each 80 players, only while the column shows
  let bios = null; const age = (r) => { bios ??= Array.from({ length: Math.ceil(ids.length / 80) }, (_, i) => ask('playerBios', { ids: ids.slice(i * 80, i * 80 + 80).join(',') }, onNews)); const row = bios.map((q) => dataOf(q)?.players[r.id]).find(Boolean); return row ? bioOf(row, d.now)?.age ?? null : null; };
  const salary = (r, i) => (!r.contract ? small('Not recorded') : i < r.years.length ? h('button', { type: 'button', class: 'fo-cell', 'data-fk': `fo-y${i}-${r.id}`, 'aria-label': `${amountOrUnknown(r.years[i], { compact: r.years[i] % 1000 === 0 })} in ${season + i}, contract for ${r.name}`, on: { click: (e) => open(r, e.currentTarget, 'Contract') } }, shortMoney(r.years[i])) : none('No contract'));
  const year = (i) => ({ label: String(season + i), num: true, sortValue: (r) => r.years[i] ?? null, render: (r) => salary(r, i) });
  const free = (v) => (v == null ? small('Not known') : v === 0 ? 'Free' : money(v)), many = (list) => (list?.length ? list.map((v, i) => [i ? ', ' : '', shortMoney(v)]) : none('None'));
  const tops = (r) => { const got = r.player?.finishes?.filter((f) => f.week <= index.regularThrough && f.points !== null) ?? []; return got.length ? { top: got.filter((f) => f.place && f.place <= 12).length, games: got.length } : null; };
  return {
    name: { label: 'Player', id0: true, sortValue: (r) => r.name, render: (r) => [r.player ? PlayerButton(r.player, (p, node) => open(r, node), { pos: true, tag: !status }) : r.name, r.franchiseId === d.me && d.inPlan(r.id) ? h('span', { class: 'sr-only' }, ' In your plan') : null] },
    own: { label: 'UPS team', sortValue: (r) => d.teamOf(r.franchiseId), render: (r) => (r.franchiseId === d.me ? h('b', null, d.teamOf(d.me)) : d.teamOf(r.franchiseId)) },
    av: { label: 'Status', sortValue: (r) => (r.player?.injury ? 0 : r.status !== 'active' ? 1 : 2), render: (r) => Availability(r, week.week) },
    win: { label: 'Contract actions', sortValue: (r) => { const a = acts(r)[0]; return a ? STAND.indexOf(a.st) * 1e13 + (a.to ?? 9e12) : made(r).length ? 9e14 : null; }, render: (r) => Actions(d, r, acts(r), made(r), (e) => open(r, e.currentTarget, 'Contract')) },
    ...matchColumns(week, { isOpen, openRow }),
    pts: { label: 'Points', num: true, sortValue: (r) => r.points, render: (r) => num(r.points) }, ppg: { label: 'PPG', num: true, sortValue: (r) => r.ppg, render: (r) => num(r.ppg) }, l4: { label: 'Last 4', num: true, sortValue: (r) => r.player?.lastFour ?? null, render: (r) => num(r.player?.lastFour) },
    pr: { label: 'Rank', num: true, sortValue: (r) => r.rank?.rank ?? null, render: (r) => (r.rank ? r.pos + r.rank.rank : none('Not ranked')) },
    t12: { label: 'Top-12 weeks', num: true, sortValue: (r) => { const t = tops(r); return t ? t.top / t.games : null; }, render: (r) => { const t = tops(r); return t ? `${t.top} of ${t.games}` : none('No games'); } }, fin: { label: 'Weekly finishes', render: (r) => (r.player && tops(r) ? WeekStrip(r.player) : none('No games')) },
    y0: year(0), y1: year(1), y2: year(2), end: { label: 'Through', num: true, sortValue: (r) => r.end, render: (r) => (r.end ? String(r.end) : none('Not known')) },
    cut: { label: 'Penalty today', num: true, sortValue: (r) => r.cut.cost, render: (r) => (!r.contract ? none('No contract') : cutState(d.me, r) ? small(cutState(d.me, r)) : r.cut.cost ? [money(r.cut.cost), small(` ${r.chargeSeason ? `on ${r.chargeSeason}` : 'season not known'}`)] : free(r.cut.cost)) }, cnet: { label: `Net, ${season + 1} cap`, num: true, sortValue: (r) => cutEffect(r, season)?.years[1].net ?? null, render: (r) => { const e = cutEffect(r, season)?.years[1]; return !e ? none('No contract') : e.net === null ? small('Not known') : e.net === 0 ? usd(0) : `${e.net > 0 ? '+' : '−'}${usd(Math.abs(e.net))}`; } }, cend: { label: 'Penalty at season’s end', num: true, sortValue: (r) => (x(r)?.y.length > 1 ? x(r).end : null), render: (r) => (x(r)?.y.length > 1 ? free(x(r).end) : none('Contract ends')) },
    x1: { label: 'One more year', num: true, sortValue: (r) => x(r)?.e1 ?? null, render: (r) => (x(r)?.e1 == null ? none('No extension') : shortMoney(x(r).e1)) }, tagv: { label: 'Tag estimate', num: true, sortValue: (r) => x(r)?.tg?.p ?? null, render: (r) => { const g = x(r)?.tg; return !g ? none('Can’t be tagged') : g.p == null ? small('Not known') : [g.al ? 'At least ' : '', shortMoney(g.p)]; } },
    type: { label: 'Type', sortValue: (r) => r.words ?? null, render: (r) => small(r.words ? r.words.split(' · ').slice(1).join(', ') || r.words : 'Not recorded') }, stat: { label: 'Status', sortValue: (r) => r.status, render: (r) => (r.status === 'active' ? 'Active' : Chip(SPOT[r.status], r.status)) }, calls: { label: 'Call-ups used', sortValue: (r) => (r.taxi?.eligible ? r.taxi.least : null), render: (r) => { const w = r.taxi?.eligible && usedWords(r.taxi, null); return w ? small(w.replace(/ call-ups used$/, '')) : r.taxi?.eligible === null ? small('Not known') : none('Not a taxi player'); } }, yl: { label: 'Years left', num: true, sortValue: (r) => r.contract?.remainingYears ?? null, render: (r) => (r.contract ? String(r.contract.remainingYears) : none('Not known')) },
    aav: { label: 'AAV', num: true, sortValue: (r) => r.contract?.aavSegments?.[0] ?? null, render: (r) => many(r.contract?.aavSegments) }, srk: { label: 'Pay rank', num: true, sortValue: (r) => paid(r)?.pay?.rank ?? null, render: (r) => (paid(r)?.pay ? r.pos + paid(r).pay.rank : none('Not ranked')) },
    tcv: { label: 'Total value', num: true, sortValue: (r) => r.contract?.tcv ?? null, render: (r) => money(r.contract?.tcv ?? null) }, gtd: { label: 'Guarantee', num: true, sortValue: (r) => r.cut.guaranteed ?? null, render: (r) => (r.cut.guaranteed == null ? none('None shown') : money(r.cut.guaranteed)) }, ern: { label: 'Earned', num: true, sortValue: (r) => r.cut.earned ?? null, render: (r) => (r.cut.earned == null ? none('None shown') : money(r.cut.earned)) },
    epw: { label: 'Earned a week', num: true, sortValue: perWeek, render: (r) => (perWeek(r) === null ? small('Not known') : money(Math.round(perWeek(r)))) }, pcap: { label: 'Share of cap', num: true, sortValue: (r) => r.contract?.currentSalary ?? null, render: (r) => (r.contract ? `${((r.contract.currentSalary / CAP) * 100).toFixed(1)}%` : none('No contract')) },
    eff: { label: `Points per ${moneyCompact(1000)}`, num: true, sortValue: (r) => paid(r)?.perThousand ?? null, render: (r) => num(paid(r)?.perThousand) }, bye: { label: 'Bye', num: true, sortValue: (r) => r.player?.bye ?? null, render: (r) => (r.player?.bye ? String(r.player.bye) : none('None')) }, age: { label: 'Age', num: true, sortValue: age, render: (r) => (age(r) === null ? none('Not known') : String(age(r))) } };
}

// ---------- what a contract can still have done to it, and what has been done ----------
const STAND = ['open', 'soon', 'off', 'next'], SHOWN = 2;
const whenWords = (d, a) => (a.ask ? 'check first' : a.st === 'open' ? `by ${a.to ? brief(a.to, d.now) : 'the contract deadline'}` : a.st === 'soon' ? `opens ${brief(a.from, d.now)}` : a.st === 'off' ? 'eligible, not open yet' : a.k === 'opt' ? `by the ${a.r.end} deadline` : `in ${d.next}`);
/** The nearest actions first, each with its last day or when it opens. What was done this season is filled in and comes last. The whole list is on his contract. */
function Actions(d, r, list, made, onOpen) {
  if (r.kind === 'Tag' && r.finalYear) return h('span', { class: 'fo-acts-c' }, h('span', null, ActionTag('tag', 'done', `Tagged for ${d.team.season}`), small('goes to auction')));
  if (!list.length && !made.length) return none('None');
  // a restructure is open to nearly every longer contract, so it gives way to anything with a day on it
  const some = [...list.filter((a) => a.k !== 'rs'), ...list.filter((a) => a.k === 'rs')], done = made.slice(0, 1), first = some.slice(0, SHOWN - (some.length > 1 ? 0 : done.length)), rest = some.length - first.length;
  return h('button', { type: 'button', class: 'fo-cell fo-acts-c', 'data-fk': `fo-win-${r.id}`, on: { click: onOpen } }, first.map((a) => h('span', null, ActionTag(a.k, stageOf(a), a.k === 'tag' ? 'Tag' : null), small(whenWords(d, a)))),
    first.length < SHOWN && done.length ? done.map((m) => h('span', null, ActionTag(m.kind, 'done'), small(m.more?.noTime ? 'this season' : brief(m.at * 1000, d.now)))) : null, rest ? small(`and ${rest} more`) : null);
}
/** Whether he can play: MFL's own listing, his place on the roster, and a bye this week. Nobody is called healthy, because a missing listing isn't proof of it. */
function Availability(r, week) {
  const hurt = r.player?.injury, bye = week && r.player?.bye === week, spot = r.status !== 'active' ? Chip(r.status === 'ir' ? 'IR spot' : SPOT[r.status], r.status) : null;
  return h('span', { class: 'mx-av' }, hurt ? h('span', { class: `mx-hurt ${/^(IR|Out|Suspended|Holdout|RETIRED)/.test(hurt.status) ? 'is-out' : 'is-maybe'}` }, h('b', null, listingText(hurt.status)), hurt.detail ? small(hurt.detail) : null) : null, spot, bye ? h('b', { class: 'mx-bye' }, 'Bye') : null, hurt || spot || bye ? null : h('span', { class: 'muted' }, 'Active'));
}

/** Which players: [key, words, test]. */
function filtersFor(d, kind) {
  const { season } = d.team, x = (r) => d.terms(r.id), left = (r) => r.contract?.remainingYears, status = (re) => (r) => re.test(r.contract?.contractStatus ?? ''), windows = (k, now) => (r) => windowsOf(d, r.id).some((w) => (!k || w[0] === k) && (!now || !w[2]));
  const can = (r) => { const y = x(r)?.y.slice(1) ?? []; return y.length > 1 && !x(r).rk && y.reduce((a, b) => a + b, 0) > 1000 * y.length; };
  return [['all', kind === 'roster' ? 'Whole roster' : 'All contracts', () => true], ['open', 'Window open now', windows(null, true)], ['ending', `Ending after ${season}`, (r) => r.finalYear], ['next', `Signed for ${season + 1}`, (r) => r.years[1] != null], ['off', 'IR and taxi', (r) => r.status !== 'active'], ['irok', 'Can go on IR', (r) => r.franchiseId === d.me && r.actions.some((a) => a.key === 'toir' && a.state === 'now')], ['taxiok', 'Can go to taxi', (r) => r.franchiseId === d.me && r.actions.some((a) => a.key === 'totaxi' && a.state === 'now')], ['tag', 'Can be tagged', canTag],
    ['cheap', `Cut for under ${moneyCompact(RULES.smallCut)}`, (r) => r.cut.cost !== null && r.cut.cost < RULES.smallCut], ['extend', 'Extension open', windows('extend', true)], ['mym', 'MYM open', windows('mym', true)], ['rs', 'Can be restructured', can], ['opt', 'Rookie option', (r) => !!x(r)?.op], ['loaded', 'Loaded', (r) => x(r)?.ld === 1], ['two', 'Two seasons left', (r) => left(r) === 2], ['three', 'Three seasons left', (r) => left(r) === 3],
    ['rookie', 'Rookie deals', status(/^Rookie/)], ['rkww', 'Rookies picked up on waivers', status(/^Rookie-WW/)], ['rkmym', 'Rookies with an MYM', status(/^Rookie-MYM/)], ['over', 'Contract is over', (r) => left(r) === 0], ['auction', 'Auction deals', status(/Auction|FAA|ERA/)], ['ext', 'Extensions', status(/Ext/)], ['waiver', 'Waiver pickups', status(/(^|-)WW($|-)/)], ['mid', 'MYMs', status(/MYM/)], ['tagged', `Tagged for ${season}`, status(/tag/i)], ...(kind === 'league' ? SIM_FRANCHISES.map((f) => [f.id, f.name, (r) => r.franchiseId === f.id]) : [])];
}

// ---------- columns give way when the page is narrow ----------
let sheet = null;
/** Hides the columns that don't fit, latest first, and says which. Quick look does its own fitting while it is open. */
function fitTo(box, plan, say) {
  if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; }
  const table = box.querySelector('table.dt'), room = box.clientWidth; if (!table || !room) return;
  if (document.getElementById('ups-app')?.classList.contains('is-docked')) { say([]); return; }   // the panel beside it chooses the columns and says so; doing both leaves the headings over the wrong ones
  if (getComputedStyle(table).display === 'block') { sheet.replaceSync(''); say([]); return; }   // on a phone these views are a list, which has a place for each figure it shows
  sheet.replaceSync('.fo-contracts table.dt{width:max-content}');
  const wide = [...table.querySelectorAll('thead th[data-column]')].map((th, i) => ({ key: th.dataset.column, label: th.textContent, may: plan.get(th.dataset.column), i, w: th.getBoundingClientRect().width })), left = wide.slice(), sum = () => Math.ceil(left.reduce((a, c) => a + c.w, 0));
  while (sum() > room) { const c = left.filter((q) => q.may > 0).sort((a, b) => b.may - a.may || b.i - a.i)[0]; if (!c) break; left.splice(left.indexOf(c), 1); }
  const gone = wide.filter((c) => !left.includes(c)); joinGroups(table, new Set(gone.map((c) => c.key))); sheet.replaceSync(gone.map((c) => `#ups-app:not(.is-docked) .fo-contracts [data-column="${c.key}"]{display:none}`).join('')); say(gone.map((c) => c.label));
}

const TONES = ['qb', 'rb', 'wr', 'te', 'kick', 'idp'];   // the position colors every chip uses
const groupTotal = (v) => (v == null ? shortMoney(v) : shortOne(v));

/** kind: 'roster' or 'league'. Returns the nodes of the page. */
export function ContractsTable(d, kind) {
  const v = viewOf(d, kind), { team } = d, everyone = kind === 'league', order = (r) => POSITIONS.indexOf(r.pos) + 1 || POSITIONS.length + 1;
  const rows = (everyone ? allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).flatMap((t) => t.rows.filter((r) => r.contract)) : team.rows.slice()).sort((a, b) => order(a) - order(b) || (a.rank?.rank ?? Infinity) - (b.rank?.rank ?? Infinity) || a.name.localeCompare(b.name));
  const ids = rows.map((r) => r.id), filters = filtersFor(d, kind), results = h('div', { class: 'fo-contracts' }), source = h('div', { class: 'mx-about' }), count = h('p', { role: 'status', class: 'fo-count' }), away = h('span', { class: 'fo-hid' }), later = () => { if (results.isConnected) draw(); };
  const words = (n) => `${plural(n, 'player')}. Points and ranks: ${weeksText(1, team.regularThrough)}.${oldPrices(d.me) ? ` ${oldPrices(d.me)}` : ''}`;
  function draw() {
    const test = filters.find((f) => f[0] === v.who)?.[2] ?? filters[0][2], q = v.query.trim(), picked = chosen(kind, v), plan = new Map(picked), weekly = !everyone && picked.some(([c]) => c === 'gm'), week = weekFacts(d, later), status = plan.has('av');
    const openRow = (r) => { v.openRow = v.openRow === r.id ? null : r.id; draw(); results.querySelector(`[data-fk="mx-${r.id}"]`)?.focus({ preventScroll: true }); }, defs = columnsFor(d, ids, later, { week, isOpen: (r) => v.openRow === r.id, openRow, status });
    const shown = rows.filter((r) => test(r) && (v.pos === 'all' || r.pos === v.pos || (v.pos === 'IDP' && ['DL', 'LB', 'DB'].includes(r.pos))) && (!q || (r.player ? matchesPlayer(r.player, q) : r.name.toLowerCase().includes(q.toLowerCase()))));
    if (weekly) shown.sort((a, b) => order(a) - order(b) || (b.player?.projected ?? -1) - (a.player?.projected ?? -1) || (b.ppg ?? -1) - (a.ppg ?? -1));   // the highest projection first at each position; one with none goes last
    const listed = !v.on && AS_LISTED.includes(v.set), phone = listed && !everyone ? PHONE[v.set] : null, groups = groupsOf(team.season, weekGroup(week)), columns = picked.filter(([c]) => defs[c]).sort((a, b) => (listed ? 0 : kindOf(a[0]) - kindOf(b[0]))).map(([key, may]) => ({ key, sortable: true, ...defs[key], ...(groups[kindOf(key)] ? { group: groups[kindOf(key)] } : {}), ...(phone && Object.hasOwn(phone, key) ? { phone: phone[key][0], phoneLabel: phone[key][1] ?? undefined } : {}), ...(may ? { fit: may } : {}) })), start = columns.find((c) => /^y\d$/.test(c.key))?.key, sort = v.sort && columns.some((c) => c.key === v.sort.key) ? v.sort : everyone && start ? { key: start, dir: 'desc' } : null;
    const total = (members, i) => { const y = commitments(members.filter((r) => r.status !== 'taxi').map((r) => r), team.season, [], 3)[i]; return y.missing ? null : y.salary; };
    count.replaceChildren(words(shown.length), ' ', away); source.replaceChildren(...(weekly || plan.has('pj') ? [MatchupSource(week, shown, { brief: !weekly })] : []));
    results.replaceChildren(shown.length ? DataTable({ caption: everyone ? 'Every contract' : 'Roster and contracts', region: `${everyone ? 'Every contract' : 'Roster and contracts'}, scrolls sideways`, columns, rows: shown, sort, onSort: (s) => { const grouped = !v.sort; v.sort = s; if (grouped && !everyone) { draw(); results.querySelector(`.sortbtn[data-k="${s.key}"]`)?.focus(); } }, tableClass: `fo-wide${weekly ? ' is-week' : ''}${phone ? (weekly ? ' on-week' : ' on-over') : ''}`, expand: weekly ? (r) => (v.openRow === r.id ? MatchupDetail(week, r) : null) : null, rowClass: (r) => (r.franchiseId === d.me && d.inPlan(r.id) ? 'is-planned' : null),
      ...(everyone || sort ? {} : { grouping: { groups: GROUPS, tone: (g) => TONES[GROUPS.indexOf(g)] ?? null, key: (r) => r.group, collapsed: v.collapsed, summaryFrom: start, summary: (c, members) => (/^y\d$/.test(c.key) ? groupTotal(total(members, Number(c.key[1]))) : '') } }) })
      : h('p', { class: 'muted' }, 'No players match. ', button('Show everyone', () => { Object.assign(v, { pos: 'all', who: 'all', query: '' }); d.draw(); })));
    fit = () => fitTo(results, plan, (l) => { away.textContent = l.length ? `Hidden to fit: ${l.join(', ')}.` : ''; }); fit();
  }
  let fit = () => {}; const size = new ResizeObserver(() => { if (results.isConnected) fit(); else size.disconnect(); }); size.observe(results);
  const choose = (on) => { v.on = on; mine.set(`office.columns.${kind}`, on); d.draw(); }, useSet = (name) => { v.on = null; v.set = name; mine.set(`office.columns.${kind}`, null); mine.set(`office.set.${kind}`, name); d.draw(); };
  const names = Object.keys(setsOf(kind)), now = new Set(chosen(kind, v).map((c) => c[0])), labels = columnsFor(d, ids, later), every = [...USUAL[kind], ...MORE[kind].map((c) => [c, 8])];
  const search = h('input', { id: 'fo-search', type: 'search', class: 'field', placeholder: 'Find a player', 'aria-label': 'Find a player', value: v.query, on: { input: (e) => { v.query = e.target.value; draw(); } } });
  const pos = toggles('Position', [['all', 'All'], ...POSITIONS.slice(0, 4).map((p) => [p, p]), ['IDP', 'IDP'], ...POSITIONS.slice(4).map((p) => [p, p])], v.pos, (p) => { v.pos = p; draw(); }); pos.node.id = 'fo-pos';
  const saveSet = () => { const name = $('#fo-set-name')?.value.trim().slice(0, 24); if (!name || Object.hasOwn(SETS[kind], name)) return; mine.set(`office.sets.${kind}`, { ...own(kind), [name]: v.on.filter((c) => c !== 'name') }); useSet(name); };
  const drop = () => { const { [v.set]: gone, ...rest } = own(kind); void gone; mine.set(`office.sets.${kind}`, rest); useSet(FIRST[kind]); };
  const chooser = h('details', { class: 'fo-menu', open: v.choosing || null, on: { toggle: (e) => { v.choosing = e.target.open; } } }, h('summary', { class: 'ubtn' }, 'Change columns'), h('div', { class: 'fo-menu-box fo-columns', role: 'group', 'aria-label': 'Columns' }, every.map(([c, p]) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: now.has(c), disabled: p === 0 || null, 'data-fk': `fo-col-${c}`, on: { change: (e) => { const set = new Set(now); if (e.target.checked) set.add(c); else set.delete(c); choose(every.map((z) => z[0]).filter((z) => set.has(z))); } } }), h('span', null, labels[c].label, p === 0 ? small(' always shown') : null))),
    v.on ? h('div', { class: 'fo-row' }, h('input', { class: 'field', id: 'fo-set-name', maxlength: 24, placeholder: 'Name this set', 'aria-label': 'Name this set of columns' }), button('Save', saveSet)) : null, !v.on && own(kind)[v.set] ? button(`Delete “${v.set}”`, drop) : null, h('b', null, 'Every table'), PhotosOption(draw), v.on ? button('Back to the usual columns', () => useSet(FIRST[kind])) : null));
  const active = (v.pos === 'all' ? 0 : 1) + (v.who === 'all' ? 0 : 1);
  draw(); if (now.has('cut') || now.has('gtd')) askLeague(team.franchiseId, 'cutPrices', {}, later);
  // the ready-made views are in sight; the menu has the same list, with an owner's own, for a phone
  const views = everyone ? null : h('div', { class: 'fo-views' }, Choice('What the table shows', names.map((n) => [n, n]), v.on ? '' : v.set, useSet));
  return [h('section', { class: `sx-main fo-roster${everyone ? '' : ' has-views'}` }, h('div', { class: 'sx-h' }, h('h3', null, everyone ? 'Every contract' : 'Roster'), count), views, h('div', { class: `fo-filters sx-tools${v.open ? ' is-open' : ''}` }, search, button(`Filters${active ? ` (${active})` : ''}`, (e) => { v.open = !v.open; e.currentTarget.setAttribute('aria-expanded', String(v.open)); e.currentTarget.parentElement.classList.toggle('is-open', v.open); }, { variant: 'fo-more-filters', expanded: v.open, fk: 'fo-filters' }), pos.node,
    select('fo-status', 'Which players', filters.map(([k, t, f]) => [k, `${t} (${rows.filter(f).length})`]), v.who, (k) => { v.who = k; draw(); }), select('fo-set', 'What the table shows', [...names.map((n) => [n, everyone ? `Columns: ${n}` : n]), ...(v.on ? [['', 'Your own columns']] : [])], v.on ? '' : v.set, (n) => n && useSet(n)), chooser,
    everyone || v.sort ? (everyone ? null : button('Group by position', () => { v.sort = null; d.draw(); })) : button(v.collapsed.size ? 'Expand all' : 'Collapse all', () => { if (v.collapsed.size) v.collapsed.clear(); else GROUPS.forEach((g) => v.collapsed.add(g)); d.draw(); }, { fk: 'fo-groups' }), everyone ? h('a', { class: 'ubtn', href: sectionHref('players', 'Browse') }, 'See how they play') : null), source, results), WhatColumnsMean(), ActionKey(), everyone ? null : HowRanksDid()];
}
/** What a column means, for the ones whose name can't say it all. */
const MEANS = [['Top-12 weeks', 'Weeks he finished in the top 12 at his position, of the regular-season weeks he has a score.'], ['Weekly finishes', 'His place at his position each week. B is his NFL bye.'], ['Contract actions', 'What can still be done with the contract, nearest day first, and what was done this season. A label that is filled in is done; every other one has not happened.'], ['Status', 'MFL’s injury listing, his place on the roster, and a bye this week. “Active” is a roster spot, not a clean bill of health.'], ['Projection', 'MFL’s estimate of his UPS points this week. A dash means MFL has none. It isn’t a score, and it isn’t xFP.'], ['Matchup rank', 'How much his opponent has given up to his position, a game, in UPS points: “the most” is the most generous of 32. For a defender, the opponent is the other offense.'], ['PPG, Last 4', 'UPS points per game: all season, and his last four games.'], ['Rank', 'His place in total points among everyone at his position.'], ['Penalty today', 'What cutting him now would charge, and the season whose cap it is charged to. His salary comes off as well: that is a different amount, and often a different season.'], ['Net, next season’s cap', 'What a cut today does to next season’s room: the salary it takes off that season, less the penalty. A plus means more room. His contract ending after this season takes no salary off the next one, so only the penalty is left.'], ['Penalty at season’s end', 'The penalty for the same cut once this season is fully paid.'],
  ['Guarantee', 'The part of the contract still owed even if he is cut.'], ['Earned', 'Salary he has already earned under this contract. A cut costs the guarantee less what is earned.'], ['AAV', 'Average annual value: set when a contract is signed or extended, and what an extension is priced from. It isn’t his salary, and a restructure never changes it. Two amounts mean he was extended early: this season’s, then the one the next extension starts from.'], ['Pay rank', 'His place in salary at his position.'], ['Call-ups used', 'How many of a taxi player’s three temporary call-ups are gone.']];
const WhatColumnsMean = () => h('details', { class: 'fo-how' }, h('summary', null, 'What the columns mean'), h('dl', { class: 'fo-box-d fo-means' }, MEANS.map(([k, t]) => [h('dt', null, k), h('dd', null, t)])));
/** Opens the roster with the contract columns showing: what each cut would cost. */
export const showCuts = (d) => { const v = viewOf(d, 'roster'); v.on = null; v.set = 'Contracts'; mine.set('office.columns.roster', null); mine.set('office.set.roster', 'Contracts'); };
/** Opens every contract with one team chosen. */
export const openTeam = (d, id) => { Object.assign(viewOf(d, 'league'), { who: id, pos: 'all', query: '', sort: null }); };
