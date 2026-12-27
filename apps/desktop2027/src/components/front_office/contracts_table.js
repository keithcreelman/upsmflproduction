// The contracts table: this team's roster, and every contract in the league. One list of columns, ready-made views of it, and views an owner names and keeps.
// Columns give way one at a time when the page has no room for them, and the page says which. Salaries open his Contract section.
import {weeksText} from '../standings/as_of.js';
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { personal } from '../../core/whose.js';
import { DataTable, joinGroups } from '../table/table.js';
import { GROUPS, allTeams, RULES, tagConfirmed, tagInReview, cutEffect } from '../../data/cap_team.js';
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
import { leagueAnswer } from '../../data/league_answers.js';
import { sectionHref } from '../kit/kit.js';
import { ActionTag, ActionKey, actionKey, ACTIONS } from './action_tag.js';
import { actionsOf, stageOf } from './action_states.js';
import { contractLog } from './contract_log_view.js';
import { weekFacts, matchColumns, nextColumns, weekGroup, weekChoices, MatchupDetail, MatchupSource, HowRanksDid } from './matchup_view.js';
import { formColumns, doesKeys } from './performance_view.js';
import { NextSeasonSummary } from './next_season_view.js';
import { PRESETS, WEEKLY, NEXT, CUTS, FORM, RENAMED, EXTRA, WEEK_ONLY, NEXT_ONLY } from './roster_presets.js';
import { listingText } from '../../data/injury_list.js';
import { shortOne, windowsOf, brief, button, select, small, usd, Choice, CAP } from './desk.js';

const SPOT = { active: 'Active', ir: 'IR', taxi: 'Taxi' }, num = (v, n = 1) => (v == null ? none('None') : v.toFixed(n));
const SETS = {
  roster: Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, p.columns.map(([c]) => c)])),
  league: { Usual: null, Contracts: ['own', 'type', 'y0', 'y1', 'y2', 'end', 'cut', 'cnet', 'cend', 'gtd', 'tcv', 'aav', 'srk', 'stat'], Performance: ['own', 'pts', 'pr', 'ppg', 'l4', 'y0', 'eff', 'age'], 'Off-season': ['own', 'y1', 'end', 'ppg', 'x1', 'tagv', 'cend', 'y2', 'age'] } };
const FIRST = { roster: 'Roster Overview', league: 'Usual' };
// [column, how early it gives way]. 0 always stays.
const USUAL = { roster: [['name', 0], ...PRESETS['Roster Overview'].columns], league: [['name', 0], ['own', 1], ['ppg', 2], ['pr', 3], ['y0', 0], ['y1', 0], ['y2', 2], ['end', 3], ['cut', 1], ['win', 4]] };
const MORE = { roster: [...new Set([...Object.values(PRESETS).flatMap((p) => p.columns.map(([c]) => c)), ...EXTRA])], league: ['cnet', 'cend', 'x1', 'tagv', 'l4', 'pts', 't12', 'fin', 'pj', 'type', 'stat', 'yl', 'aav', 'srk', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'eff', 'bye', 'age'] };
/** What a column is about, in the order the groups stand: how he plays, what he costs now, what is owed later, what a cut would do, and the rest of the contract. */
const WEEK = ['gm', 'nx', 'act', 'pj', 'lv', 'mu', 'ga', 'tw'], FOE = ['foe'], AHEAD = ['ah', 'po'], PLAY = ['gms', 'pts', 'ppg', 'l4', 'l4s', 'tr', 'pr', 'apr', 'con', 't12', 'fin', 'key', 'eff', 'bye', 'age'], NOW = ['y0', 'pcap', 'epw', 'srk', 'stat', 'calls'], LATER = ['st27', 'y1', 'y2', 'end', 'len', 'yl', 'x1', 'tagv'], ACTS = ['win'], IF_CUT = ['cut', 'n0', 'cnet', 'n2', 'cend'], TERMS = ['type', 'aav', 'tcv', 'gtd', 'ern'];
const BLOCKS = [[], PLAY, WEEK, FOE, AHEAD, NOW, LATER, ACTS, IF_CUT, TERMS], kindOf = (c) => Math.max(0, BLOCKS.findIndex((b) => b.includes(c)));
const groupsOf = (season, week) => [null, { key: 'play', label: 'Form' }, { key: 'week', label: week }, { key: 'foe', label: 'The other team', short: 'Opponent' }, { key: 'ahead', label: 'What is ahead', short: 'Ahead' }, { key: 'now', label: `${season} cost` }, { key: 'later', label: `${season + 1} and later`, short: `${season + 1}+` }, { key: 'acts', label: 'What you can do', short: 'Actions' }, { key: 'cuts', label: 'If he is cut', short: 'If cut' }, { key: 'terms', label: 'Contract terms', short: 'Terms' }];
const mine = personal(store), own = (kind) => { const v = mine.get(`office.sets.${kind}`, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const setsOf = (kind) => ({ ...SETS[kind], ...own(kind) });

/** Each view's columns as this owner has set them: { view: [column, …] }. A view that isn't here has its own. An order kept before December 27, 2026 belonged to whichever view was on. */
const layoutsOf = (kind) => { const v = mine.get(`office.layout.${kind}`, {}), old = mine.get(`office.columns.${kind}`, null), good = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; return Array.isArray(old) ? { [setOf(kind)]: old.filter((c) => c !== 'name'), ...good } : good; };
const setOf = (kind) => { const kept = mine.get(`office.set.${kind}`, ''), name = kind === 'roster' && !Object.hasOwn(own(kind), kept) && Object.hasOwn(RENAMED, kept) ? RENAMED[kept] : kept; return Object.hasOwn(setsOf(kind), name) ? name : FIRST[kind]; };
/** Everything a table is set to, for this visit. The view, its columns and their order are kept in this browser. */
const viewOf = (d, kind) => Object.assign(d.view.tables[kind] ??= { pos: 'all', who: 'all', query: '', sort: null, collapsed: new Set(), open: false, choosing: false, week: null }, { set: setOf(kind), layout: layoutsOf(kind)[setOf(kind)] ?? null });
/** The columns showing, in order: [[column, how early it gives way]]. */
function chosen(kind, v) {
  const list = v.layout ?? setsOf(kind)[v.set], ready = kind === 'roster' ? PRESETS[v.set]?.columns : null, usual = USUAL[kind];
  if (!list) return usual;
  if (ready) { const gives = new Map(ready); return [['name', 0], ...list.map((c) => [c, gives.get(c) ?? 5])]; }
  const first = list.filter((c) => !['own', 'type', 'win'].includes(c)); return [['name', 0], ...list.map((c, i) => [c, first.indexOf(c) > -1 && first.indexOf(c) < 2 ? 0 : i + 1])];
}

function columnsFor(d, ids, onNews, { week = weekFacts(d, onNews), isOpen = () => false, openRow = () => {}, status = false, weekly = false, pos = 'all', shown = [] } = {}) {
  const { season } = d.team, { index, snapshot } = d, weeks = snapshot.transactions ? contractStartWeeks(snapshot.transactions.rows, season) : null, open = (r, node, tab) => openPlayerProfile(r.id, node, { snapshot, ...(tab ? { tab } : {}) });
  const x = (r) => d.terms(r.id), pay = new Map(), paid = (r) => { if (!r.player) return null; if (!pay.has(r.id)) pay.set(r.id, payFacts(index, r.player)); return pay.get(r.id); };
  const perWeek = (r) => (r.contract && weeks ? r.contract.currentSalary / (SEASON_WEEKS + 1 - (weeks.get(r.id) ?? 1)) : null);
  let log = null; const made = (r) => { log ??= contractLog(d)?.rows ?? []; return log.filter((m) => m.player === r.id && m.team === r.franchiseId && !m.void && actionKey(m.kind)); };
  const todo = new Map(), acts = (r) => { if (!todo.has(r.id)) { const list = actionsOf(d, r).filter((a) => stageOf(a)); todo.set(r.id, list.sort((a, b) => STAND.indexOf(a.st) - STAND.indexOf(b.st) || (a.to ?? 9e15) - (b.to ?? 9e15))); } return todo.get(r.id); };
  // birth dates come in one read for each 80 players, only while the column shows
  let bios = null; const age = (r) => { bios ??= Array.from({ length: Math.ceil(ids.length / 80) }, (_, i) => ask('playerBios', { ids: ids.slice(i * 80, i * 80 + 80).join(',') }, onNews)); const row = bios.map((q) => dataOf(q)?.players[r.id]).find(Boolean); return row ? bioOf(row, d.now)?.age ?? null : null; };
  const salary = (r, i) => (!r.contract ? small('Not recorded') : i < r.years.length ? h('button', { type: 'button', class: 'fo-cell', 'data-fk': `fo-y${i}-${r.id}`, 'aria-label': `${amountOrUnknown(r.years[i], { compact: r.years[i] % 1000 === 0 })} in ${season + i}, contract for ${r.name}`, on: { click: (e) => open(r, e.currentTarget, 'Contract') } }, shortMoney(r.years[i])) : none('No contract'));
  const year = (i) => ({ label: String(season + i), menuLabel: `${season + i} salary`, num: true, sortValue: (r) => r.years[i] ?? null, render: (r) => salary(r, i) });
  const free = (v) => (v == null ? small('Not known') : v === 0 ? 'Free' : money(v)), many = (list) => (list?.length ? list.map((v, i) => [i ? ', ' : '', shortMoney(v)]) : none('None'));
  const net = (i) => ({ label: `Net ${season + i}`, menuLabel: `Net ${season + i} cap if cut`, num: true, sortValue: (r) => cutEffect(r, season)?.years[i].net ?? null, render: (r) => { const e = cutEffect(r, season)?.years[i]; return !e ? none('No contract') : e.net === null ? small('Not known') : e.net === 0 ? usd(0) : h('span', { class: e.net > 0 ? 'mx-more' : 'mx-less' }, `${e.net > 0 ? '+' : '−'}${usd(Math.abs(e.net))}`); } });
  const goes = (r) => (!r.contract ? 0 : r.years[1] != null ? (r.status === 'taxi' ? 2 : 3) : 1);
  const tops = (r) => { const got = r.player?.finishes?.filter((f) => f.week <= index.regularThrough && f.points !== null) ?? []; return got.length ? { top: got.filter((f) => f.place && f.place <= 12).length, games: got.length } : null; };
  const form = { ppg: { label: 'PPG', num: true, sortValue: (r) => r.ppg, render: (r) => num(r.ppg) }, l4: { label: 'Last 4', num: true, sortValue: (r) => r.player?.lastFour ?? null, render: (r) => num(r.player?.lastFour) }, pr: { label: 'Rank', num: true, sortValue: (r) => r.rank?.rank ?? null, render: (r) => (r.rank ? r.pos + r.rank.rank : none('Not ranked')) } };
  return {
    name: { label: 'Player', id0: true, sortValue: (r) => r.name, render: (r) => [r.player ? PlayerButton(r.player, (p, node) => open(r, node), { pos: true }) : r.name, r.franchiseId === d.me && d.inPlan(r.id) ? h('span', { class: 'sr-only' }, ' In your plan') : null] },
    own: { label: 'UPS team', sortValue: (r) => d.teamOf(r.franchiseId), render: (r) => (r.franchiseId === d.me ? h('b', null, d.teamOf(d.me)) : d.teamOf(r.franchiseId)) },
    av: { label: 'Status', sortValue: (r) => (r.player?.injury ? 0 : r.status !== 'active' ? 1 : 2), render: (r) => Availability(r, week.week) },
    win: { label: 'Contract actions', sortValue: (r) => { const a = acts(r)[0]; return a ? STAND.indexOf(a.st) * 1e13 + (a.to ?? 9e12) : made(r).length ? 9e14 : null; }, render: (r) => Actions(d, r, acts(r), made(r), (e) => open(r, e.currentTarget, 'Contract')) },
    pts: { label: 'Points', num: true, sortValue: (r) => r.points, render: (r) => num(r.points) },
    t12: { label: 'Top-12 weeks', num: true, sortValue: (r) => { const t = tops(r); return t ? t.top / t.games : null; }, render: (r) => { const t = tops(r); return t ? `${t.top} of ${t.games}` : none('No games'); } }, fin: { label: 'Weekly finishes', render: (r) => (r.player && tops(r) ? WeekStrip(r.player) : none('No games')) },
    y0: year(0), y1: year(1), y2: year(2), end: { label: 'Through', num: true, sortValue: (r) => r.end, render: (r) => (r.end ? String(r.end) : none('Not known')) },
    cut: { label: 'Release penalty', phoneLabel: 'If cut', num: true, sortValue: (r) => r.cut.cost, render: (r) => (!r.contract ? none('No contract') : cutState(d.me, r) ? small(cutState(d.me, r)) : r.cut.cost ? [money(r.cut.cost), small(` ${r.chargeSeason ? `in ${r.chargeSeason}` : 'season not known'}`)] : free(r.cut.cost)) }, n0: net(0), cnet: net(1), n2: net(2),
    len: { label: 'Runs through', phoneLabel: 'Through', num: true, sortValue: (r) => r.end, render: (r) => (r.end ? [String(r.end), small(` ${r.contract.remainingYears === 1 ? 'last year' : `${r.contract.remainingYears} years left`}`)] : none('Not known')) },
    st27: { label: `In ${season + 1}`, sortValue: goes, render: (r) => { const g = goes(r); return !g ? none('No contract recorded') : g === 1 ? h('span', { class: 'nx-st is-out' }, r.kind === 'Tag' ? 'Goes to auction' : 'Contract ends') : h('span', { class: 'nx-st is-in' }, h('b', null, 'Signed'), g === 2 ? small(' taxi') : null); } },
    cend: { label: 'Penalty at season’s end', sub: 'estimate', num: true, sortValue: (r) => (x(r)?.y.length > 1 ? x(r).end : null), render: (r) => (x(r)?.y.length > 1 ? free(x(r).end) : none('Contract ends')) },
    x1: { label: 'One more year', num: true, sortValue: (r) => x(r)?.e1 ?? null, render: (r) => (x(r)?.e1 == null ? none('No extension') : shortMoney(x(r).e1)) }, tagv: { label: 'Tag', sub: 'estimate', num: true, sortValue: (r) => x(r)?.tg?.p ?? null, render: (r) => { const g = x(r)?.tg; return !g ? none('Can’t be tagged') : tagInReview(r) ? small('Awaiting review') : g.p == null ? small('Not known') : [g.al ? 'At least ' : '', shortMoney(g.p)]; } },
    type: { label: 'Type', sortValue: (r) => r.words ?? null, render: (r) => small(r.words ? r.words.split(' · ').slice(1).join(', ') || r.words : 'Not recorded') }, stat: { label: 'Status', sortValue: (r) => r.status, render: (r) => (r.status === 'active' ? 'Active' : Chip(SPOT[r.status], r.status)) }, calls: { label: 'Call-ups used', sortValue: (r) => (r.taxi?.eligible ? r.taxi.least : null), render: (r) => { const w = r.taxi?.eligible && usedWords(r.taxi, null); return w ? small(w.replace(/ call-ups used$/, '')) : r.taxi?.eligible === null ? small('Not known') : none('Not a taxi player'); } }, yl: { label: 'Years left', num: true, sortValue: (r) => r.contract?.remainingYears ?? null, render: (r) => (r.contract ? String(r.contract.remainingYears) : none('Not known')) },
    aav: { label: 'AAV', num: true, sortValue: (r) => r.contract?.aavSegments?.[0] ?? null, render: (r) => many(r.contract?.aavSegments) }, srk: { label: 'Pay rank', num: true, sortValue: (r) => paid(r)?.pay?.rank ?? null, render: (r) => (paid(r)?.pay ? r.pos + paid(r).pay.rank : none('Not ranked')) },
    tcv: { label: 'Total value', num: true, sortValue: (r) => r.contract?.tcv ?? null, render: (r) => money(r.contract?.tcv ?? null) }, gtd: { label: 'Guarantee', num: true, sortValue: (r) => r.cut.guaranteed ?? null, render: (r) => (r.cut.guaranteed == null ? none('None shown') : money(r.cut.guaranteed)) }, ern: { label: 'Earned', num: true, sortValue: (r) => r.cut.earned ?? null, render: (r) => (r.cut.earned == null ? none('None shown') : money(r.cut.earned)) },
    epw: { label: 'Earned a week', num: true, sortValue: perWeek, render: (r) => (perWeek(r) === null ? small('Not known') : money(Math.round(perWeek(r)))) }, pcap: { label: 'Share of cap', num: true, sortValue: (r) => r.contract?.currentSalary ?? null, render: (r) => (r.contract ? `${((r.contract.currentSalary / CAP) * 100).toFixed(1)}%` : none('No contract')) },
    eff: { label: `Points per ${moneyCompact(1000)}`, num: true, sortValue: (r) => paid(r)?.perThousand ?? null, render: (r) => num(paid(r)?.perThousand) }, bye: { label: 'Bye', num: true, sortValue: (r) => r.player?.bye ?? null, render: (r) => (r.player?.bye ? String(r.player.bye) : none('None')) }, age: { label: 'Age', num: true, sortValue: age, render: (r) => (age(r) === null ? none('Not known') : String(age(r))) },
    ...formColumns(d, pos), ...matchColumns(week, { isOpen, openRow, rows: shown }), ...(weekly ? {} : { ...nextColumns(week), ...form }) };
}

// ---------- what a contract can still have done to it, and what has been done ----------
const STAND = ['open', 'soon', 'off', 'next'];
const whenWords = (d, a) => (a.ask ? null : a.st === 'open' ? `by ${a.to ? brief(a.to, d.now) : 'the contract deadline'}` : a.st === 'soon' ? `opens ${brief(a.from, d.now)}` : a.st === 'off' ? 'not open yet' : a.k === 'opt' ? `by the ${a.r.end} deadline` : `in ${d.next}`);
const doneWords = (d, m) => (m.more?.noTime ? 'this season' : brief(m.at * 1000, d.now));
/** The nearest action with its last day or when it opens, on one line, and how many more there are. What was done this season is filled in. The whole list is on his contract. */
function Actions(d, r, list, made, onOpen) {
  if (r.kind === 'Tag' && r.finalYear) return h('span', { class: 'fo-acts-c' }, h('span', null, ActionTag('tag', 'done', `Tagged for ${d.team.season}`), small('goes to auction')));
  if (!list.length && !made.length) return none('None');
  // a restructure is open to nearly every longer contract, so it gives way to anything with a day on it
  const some = [...list.filter((a) => a.k !== 'rs'), ...list.filter((a) => a.k === 'rs')], [first, ...rest] = some, done = made[0], after = first ? [...rest.map((a) => [a.what, a.ask ? 'awaiting review' : whenWords(d, a)]), ...(done ? [[ACTIONS[actionKey(done.kind)][2], doneWords(d, done)]] : [])] : [], more = after.map(([k, w]) => `${k}, ${w}`).join('; ');
  return h('button', { type: 'button', class: 'fo-cell fo-acts-c', 'data-fk': `fo-win-${r.id}`, title: more ? `Also: ${more}` : null, on: { click: onOpen } }, h('span', null, first ? [ActionTag(first.k, stageOf(first), first.k === 'tag' ? (first.ask ? 'Tag, awaiting review' : 'Tag') : null), whenWords(d, first) ? small(whenWords(d, first)) : null] : [ActionTag(done.kind, 'done'), small(doneWords(d, done))],
    more ? h('span', { class: 'fo-more-n' }, h('span', { 'aria-hidden': 'true' }, `+${after.length}`), h('span', { class: 'sr-only' }, ` Also: ${more}`)) : null));
}
/** Whether he can play: MFL's own listing, his place on the roster, and a bye this week. Nobody is called healthy, because a missing listing isn't proof of it. */
function Availability(r, week) {
  const hurt = r.player?.injury, bye = week && r.player?.bye === week, named = r.status === 'ir' ? 'IR spot' : SPOT[r.status], spot = r.status !== 'active' && !hurt ? Chip(named, r.status) : null;
  return h('span', { class: 'mx-av' }, hurt ? h('span', { class: `mx-hurt ${/^(IR|Out|Suspended|Holdout|RETIRED)/.test(hurt.status) ? 'is-out' : 'is-maybe'}` }, h('b', null, listingText(hurt.status)), small([hurt.detail, r.status !== 'active' ? named : null].filter(Boolean).join(', '))) : null, spot, bye ? h('b', { class: 'mx-bye' }, 'Bye') : null, hurt || spot || bye ? null : h('span', { class: 'muted' }, 'Active'));
}

/** Which players: [key, words, test]. */
function filtersFor(d, kind) {
  const { season } = d.team, x = (r) => d.terms(r.id), left = (r) => r.contract?.remainingYears, status = (re) => (r) => re.test(r.contract?.contractStatus ?? ''), windows = (k, now) => (r) => windowsOf(d, r.id).some((w) => (!k || w[0] === k) && (!now || !w[2]));
  const can = (r) => { const y = x(r)?.y.slice(1) ?? []; return y.length > 1 && !x(r).rk && y.reduce((a, b) => a + b, 0) > 1000 * y.length; };
  return [['all', kind === 'roster' ? 'Whole roster' : 'All contracts', () => true], ['open', 'Window open now', windows(null, true)], ['ending', `Ending after ${season}`, (r) => r.finalYear], ['next', `Signed for ${season + 1}`, (r) => r.years[1] != null], ['off', 'IR and taxi', (r) => r.status !== 'active'], ['irok', 'Can go on IR', (r) => r.franchiseId === d.me && r.actions.some((a) => a.key === 'toir' && a.state === 'now')], ['taxiok', 'Can go to taxi', (r) => r.franchiseId === d.me && r.actions.some((a) => a.key === 'totaxi' && a.state === 'now')], ['tag', 'Can be tagged', tagConfirmed], ['tagask', 'Tag awaiting review', tagInReview],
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
  const wide = [...table.querySelectorAll('thead th[data-column]')].map((th, i) => ({ key: th.dataset.column, label: th.querySelector('.dt-two')?.firstChild.textContent ?? th.textContent, may: plan.get(th.dataset.column), i, w: th.getBoundingClientRect().width })), left = wide.slice(), sum = () => Math.ceil(left.reduce((a, c) => a + c.w, 0));
  while (sum() > room) { const c = left.filter((q) => q.may > 0).sort((a, b) => b.may - a.may || b.i - a.i)[0]; if (!c) break; left.splice(left.indexOf(c), 1); }
  const gone = wide.filter((c) => !left.includes(c)); joinGroups(table, new Set(gone.map((c) => c.key))); sheet.replaceSync(gone.map((c) => `#ups-app:not(.is-docked) .fo-contracts [data-column="${c.key}"]{display:none}`).join('')); say(gone.map((c) => c.label));
}

const TONES = ['qb', 'rb', 'wr', 'te', 'kick', 'idp'];   // the position colors every chip uses
const groupTotal = (v) => (v == null ? shortMoney(v) : shortOne(v));

/** Where each figure goes on a phone, for a view's own columns or an owner's: { column: [place, short heading] }. brief: only what the short list keeps. */
function phonePlaces(preset, picked, brief) {
  const keys = picked.map(([c]) => c).filter((c) => c !== 'name'), figure = keys.includes(preset?.phone.figure) ? preset.phone.figure : keys[0], rest = keys.filter((c) => c !== figure), want = preset ? (brief ? preset.phone.compact : preset.phone.full) : [];
  const ready = want.flatMap((c) => (c === 'key' && !rest.includes('key') ? rest.filter((k) => /^st\d$/.test(k)).slice(0, 4) : rest.includes(c) ? [c] : [])), added = rest.filter((c) => !ready.includes(c) && !preset?.columns.some(([k]) => k === c) && !/^st\d$/.test(c));
  return new Map([['name', ['name']], [figure, ['figure']], ...(preset ? (brief ? ready : [...ready, ...added]) : rest.slice(0, brief ? 3 : 12)).map((c) => [c, ['under']])]);
}
/** The week a lineup question is about: the one being played, until every game this team's players have in it is over. */
function usualWeek(d, rows, later) { const f = weekFacts(d, later); if (!f.games || f.open === null || f.open >= 17) return f.open; const games = rows.filter((r) => r.status !== 'taxi').map((r) => f.now_(r)).filter((w) => w?.game); return games.length && games.every((w) => w.phase === 'over') ? f.open + 1 : f.open; }

/** kind: 'roster' or 'league'. Returns the nodes of the page. */
export function ContractsTable(d, kind) {
  const v = viewOf(d, kind), { team } = d, everyone = kind === 'league', preset = everyone ? null : PRESETS[v.set] ?? null, order = (r) => POSITIONS.indexOf(r.pos) + 1 || POSITIONS.length + 1;
  const rows = (everyone ? allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).flatMap((t) => t.rows.filter((r) => r.contract)) : team.rows.slice()).sort((a, b) => order(a) - order(b) || (a.rank?.rank ?? Infinity) - (b.rank?.rank ?? Infinity) || a.name.localeCompare(b.name));
  const ids = rows.map((r) => r.id), filters = filtersFor(d, kind), results = h('div', { class: 'fo-contracts' }), source = h('div', { class: 'mx-about' }), weekPick = h('div', { class: 'mx-pick' }), count = h('p', { role: 'status', class: 'fo-count' }), away = h('span', { class: 'fo-hid' }), later = () => { if (results.isConnected) draw(); };
  const words = (n) => `${plural(n, 'player')}. Points and ranks: ${weeksText(1, team.regularThrough)}.${oldPrices(d.me) ? ` ${oldPrices(d.me)}` : ''}`, short = () => !everyone && mine.get('office.compact.roster', true) !== false;
  function draw() {
    const test = filters.find((f) => f[0] === v.who)?.[2] ?? filters[0][2], q = v.query.trim(), base = chosen(kind, v), weekly = !everyone && base.some(([c]) => c === 'gm'), picked = base.flatMap(([c, p]) => (c === 'key' ? doesKeys(v.pos).map((k, i) => [k, k === 'key' ? p : p + i]) : [[c, p]])), plan = new Map(picked), usual = weekly ? usualWeek(d, rows, later) : null, week = weekFacts(d, later, weekly ? v.week ?? usual : null), status = plan.has('av');
    const openRow = (r) => { v.openRow = v.openRow === r.id ? null : r.id; draw(); results.querySelector(`[data-fk="mx-${r.id}"]`)?.focus({ preventScroll: true }); };
    const shown = rows.filter((r) => test(r) && (v.pos === 'all' || r.pos === v.pos || (v.pos === 'IDP' && ['DL', 'LB', 'DB'].includes(r.pos))) && (!q || (r.player ? matchesPlayer(r.player, q) : r.name.toLowerCase().includes(q.toLowerCase())))), defs = columnsFor(d, ids, later, { week, isOpen: (r) => v.openRow === r.id, openRow, status, weekly, pos: v.pos, shown });
    if (weekly) shown.sort((a, b) => order(a) - order(b) || (week.projected(b) ?? -1) - (week.projected(a) ?? -1) || (b.ppg ?? -1) - (a.ppg ?? -1));   // the highest projection first at each position; one with none goes last
    if (preset && v.set === NEXT) shown.sort((a, b) => order(a) - order(b) || defs.st27.sortValue(b) - defs.st27.sortValue(a) || (b.ppg ?? -1) - (a.ppg ?? -1));   // who is signed first, then who isn't
    if (preset && v.set === FORM) shown.sort((a, b) => order(a) - order(b) || (b.ppg ?? -1) - (a.ppg ?? -1));
    const listed = !everyone || v.layout !== null, brief_ = short(), phone = everyone ? null : phonePlaces(preset, picked, brief_), usualGroups = groupsOf(team.season, weekGroup(week)), own_ = preset?.groups(team.season, weekGroup(week)) ?? [], groupFor = (c) => { const g = own_.find(([, , , keys]) => keys.includes(c)); if (g) return { key: g[0], label: g[1], ...(g[2] ? { short: g[2] } : {}) }; const u = usualGroups[kindOf(c)]; return u && !own_.some(([k]) => k === u.key) ? u : u ? { ...u, key: `${u.key}2` } : null; };
    const columns = picked.filter(([c]) => defs[c]).sort((a, b) => (listed ? 0 : kindOf(a[0]) - kindOf(b[0]))).map(([key, may]) => { const g = groupFor(key); return { key, sortable: true, ...defs[key], ...(g ? { group: g } : {}), ...(phone?.has(key) ? { phone: phone.get(key)[0] } : {}), ...(may ? { fit: may } : {}) }; }), start = columns.find((c) => /^y\d$/.test(c.key))?.key, sort = v.sort && columns.some((c) => c.key === v.sort.key) ? v.sort : everyone && start ? { key: start, dir: 'desc' } : null;
    const total = (members, i) => { const y = commitments(members.filter((r) => r.status !== 'taxi').map((r) => r), team.season, [], 3)[i]; return y.missing ? null : y.salary; };
    count.replaceChildren(words(shown.length), ' ', away); source.replaceChildren(...(weekly || ['pj', 'mu', 'nx'].some((c) => plan.has(c)) ? [MatchupSource(week, shown, { next: !weekly })] : preset && v.set === CUTS ? [CutNotes(d)] : preset && v.set === FORM ? [FormNotes(d)] : preset && v.set === NEXT ? [NextSeasonSummary(d)] : []));
    weekPick.replaceChildren(...(weekly ? [select('mx-week', 'Week', weekChoices(week), String(week.week ?? 17), (w) => { v.week = Number(w) === usual ? null : Number(w); draw(); document.getElementById('mx-week')?.focus(); }, { hidden: false }), v.week === null ? null : button(`Back to Week ${usual}`, () => { v.week = null; draw(); document.getElementById('mx-week')?.focus(); }, { variant: 'sm' })].filter(Boolean) : []));
    const note = v.set === NEXT && preset ? (g) => { const m = shown.filter((r) => r.group === g), y = m.filter((r) => r.years[1] != null).length; return small(`${y} signed, ${m.length - y} not `); } : undefined;
    results.replaceChildren(shown.length ? DataTable({ caption: everyone ? 'Every contract' : 'Roster and contracts', region: `${everyone ? 'Every contract' : 'Roster and contracts'}, scrolls sideways`, columns, rows: shown, sort, onSort: (s) => { const grouped = !v.sort; v.sort = s; if (grouped && !everyone) { draw(); results.querySelector(`.sortbtn[data-k="${s.key}"]`)?.focus(); } }, tableClass: `fo-wide${status ? ' has-status' : ''}${phone ? (brief_ ? ' on-brief' : ' on-full') : ''}`, expand: weekly ? (r) => (v.openRow === r.id ? MatchupDetail(week, r) : null) : null, rowClass: (r) => (r.franchiseId === d.me && d.inPlan(r.id) ? 'is-planned' : null),
      ...(everyone || sort ? {} : { grouping: { groups: GROUPS, tone: (g) => TONES[GROUPS.indexOf(g)] ?? null, key: (r) => r.group, collapsed: v.collapsed, note, summaryFrom: start, summary: (c, members) => (/^y\d$/.test(c.key) ? groupTotal(total(members, Number(c.key[1]))) : '') } }) })
      : h('p', { class: 'muted' }, 'No players match. ', button('Show everyone', () => { Object.assign(v, { pos: 'all', who: 'all', query: '' }); d.draw(); })));
    fit = () => fitTo(results, plan, (l) => { away.textContent = l.length ? `Hidden to fit: ${l.join(', ')}.` : ''; }); fit();
  }
  let fit = () => {}; const size = new ResizeObserver(() => { if (results.isConnected) fit(); else size.disconnect(); }); size.observe(results);
  // a view an owner named keeps its columns under that name, with their own things, so the shared list of layouts never holds a name somebody typed; a change to one of the site's own is kept beside it, so the original is always there to go back to
  const isOwn = Object.hasOwn(own(kind), v.set), lay = (list) => { const { [v.set]: gone, ...rest } = layoutsOf(kind); void gone; mine.set(`office.columns.${kind}`, null); if (isOwn && list) mine.set(`office.sets.${kind}`, { ...own(kind), [v.set]: list }); else mine.set(`office.layout.${kind}`, list ? { ...rest, [v.set]: list } : rest); d.draw(); };
  const useSet = (name) => { if (Array.isArray(mine.get(`office.columns.${kind}`, null))) { if (isOwn) mine.set(`office.sets.${kind}`, { ...own(kind), [v.set]: v.layout }); else mine.set(`office.layout.${kind}`, layoutsOf(kind)); mine.set(`office.columns.${kind}`, null); } mine.set(`office.set.${kind}`, name); d.draw(); };
  const names = Object.keys(setsOf(kind)), current = chosen(kind, v).map((c) => c[0]).filter((c) => c !== 'name'), weeklyNow = current.includes('gm'), labels = columnsFor(d, ids, later, { weekly: weeklyNow }), labelOf = (c) => labels[c]?.menuLabel ?? labels[c]?.label ?? { act: 'Actual points', lv: 'Live projection', ah: 'Next three games' }[c], every = [...new Set([...USUAL[kind].map((c) => c[0]), ...MORE[kind]])].filter((c) => c !== 'name' && (everyone || !(weeklyNow ? NEXT_ONLY : WEEK_ONLY).includes(c))), still = every.filter((c) => !current.includes(c) && labelOf(c)), changed = v.layout !== null;
  const search = h('input', { id: 'fo-search', type: 'search', class: 'field', placeholder: 'Find a player', 'aria-label': 'Find a player', value: v.query, on: { input: (e) => { v.query = e.target.value; draw(); } } });
  const pos = toggles('Position', [['all', 'All'], ...POSITIONS.slice(0, 4).map((p) => [p, p]), ['IDP', 'IDP'], ...POSITIONS.slice(4).map((p) => [p, p])], v.pos, (p) => { v.pos = p; draw(); }); pos.node.id = 'fo-pos';
  const saveSet = () => { const name = $('#fo-set-name')?.value.trim().slice(0, 24); if (!name || Object.hasOwn(SETS[kind], name) || Object.hasOwn(RENAMED, name)) return; mine.set(`office.sets.${kind}`, { ...own(kind), [name]: current }); const { [v.set]: gone, ...rest } = layoutsOf(kind); void gone; mine.set(`office.layout.${kind}`, rest); mine.set(`office.columns.${kind}`, null); useSet(name); };
  const drop = () => { const { [v.set]: gone, ...rest } = own(kind); void gone; mine.set(`office.sets.${kind}`, rest); useSet(FIRST[kind]); };
  const swap = (i, by) => { const list = current.slice(), j = i + by; [list[i], list[j]] = [list[j], list[i]]; lay(list); };
  const moveBtn = (c, i, by, mark, words_) => h('button', { type: 'button', class: 'ubtn sm', 'data-fk': `fo-mv-${c}-${by}`, disabled: i + by < 0 || i + by >= current.length || null, 'aria-label': `Move ${labelOf(c) ?? c} ${words_}`, on: { click: () => swap(i, by) } }, mark);
  const chooser = h('details', { class: 'fo-menu', open: v.choosing || null, on: { toggle: (e) => { v.choosing = e.target.open; } } }, h('summary', { class: 'ubtn', 'data-fk': 'fo-columns' }, 'Change columns'), h('div', { class: 'fo-menu-box fo-columns', role: 'group', 'aria-label': `Columns of ${v.set}` },
    h('b', null, `${v.set}: columns, in order`), h('ol', { class: 'fo-order' }, current.map((c, i) => h('li', null, h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: true, 'data-fk': `fo-col-${c}`, on: { change: () => lay(current.filter((z) => z !== c)) } }), h('span', null, labelOf(c) ?? c)), h('span', { class: 'fo-mvs' }, moveBtn(c, i, -1, '↑', 'earlier'), moveBtn(c, i, 1, '↓', 'later'))))),
    changed ? button(`Restore the default ${everyone ? 'columns' : v.set}`, () => lay(null), { fk: 'fo-restore' }) : null, h('b', null, 'Add a column'), h('div', { class: 'fo-add' }, still.map((c) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', 'data-fk': `fo-col-${c}`, on: { change: () => lay([...current, c]) } }), h('span', null, labelOf(c))))),
    h('b', null, 'Keep these columns under a name'), h('div', { class: 'fo-row' }, h('input', { class: 'field', id: 'fo-set-name', maxlength: 24, placeholder: 'Name this view', 'aria-label': 'Name this view' }), button('Save', saveSet)), isOwn ? button(`Delete “${v.set}”`, drop) : null, h('b', null, 'Every table'), PhotosOption(draw)));
  const active = (v.pos === 'all' ? 0 : 1) + (v.who === 'all' ? 0 : 1);
  draw(); if (current.includes('cut') || current.includes('gtd')) askLeague(team.franchiseId, 'cutPrices', {}, later);
  // the ready-made views are in sight; the menu has the same list, with an owner's own, for a phone
  const density = everyone ? null : button(short() ? 'Show full details' : 'Show the short list', () => { mine.set('office.compact.roster', !short()); d.draw(); }, { variant: 'sm fo-brief', fk: 'fo-density' });
  const views = everyone ? null : h('div', { class: 'fo-views' }, Choice('What the table shows', names.map((n) => [n, n]), v.set, useSet)), about = everyone ? null : h('div', { class: 'fo-about' }, h('p', null, preset?.about ?? 'Your own view.', changed ? [' ', h('b', null, 'You changed its columns. '), button('Restore the default', () => lay(null), { variant: 'sm', fk: 'fo-restore-top' })] : null), density, weekPick);
  return [h('section', { class: `sx-main fo-roster${everyone ? '' : ' has-views'}` }, h('div', { class: 'sx-h' }, h('h3', null, everyone ? 'Every contract' : 'Roster'), count), views, h('div', { class: `fo-filters sx-tools${v.open ? ' is-open' : ''}` }, search, button(`Filters${active ? ` (${active})` : ''}`, (e) => { v.open = !v.open; e.currentTarget.setAttribute('aria-expanded', String(v.open)); e.currentTarget.parentElement.classList.toggle('is-open', v.open); }, { variant: 'fo-more-filters', expanded: v.open, fk: 'fo-filters' }), pos.node,
    select('fo-status', 'Which players', filters.map(([k, t, f]) => [k, `${t} (${rows.filter(f).length})`]), v.who, (k) => { v.who = k; draw(); }), select('fo-set', 'What the table shows', names.map((n) => [n, everyone ? `Columns: ${n}` : n]), v.set, useSet), chooser,
    everyone || v.sort ? (everyone ? null : button('Group by position', () => { v.sort = null; d.draw(); })) : button(v.collapsed.size ? 'Expand all' : 'Collapse all', () => { if (v.collapsed.size) v.collapsed.clear(); else GROUPS.forEach((g) => v.collapsed.add(g)); d.draw(); }, { fk: 'fo-groups' }), everyone ? h('a', { class: 'ubtn', href: sectionHref('players', 'Browse') }, 'See how they play') : null), about, source, results), WhatColumnsMean(), ActionKey(), !everyone && ['mu', 'ga'].some((c) => current.includes(c)) ? HowRanksDid() : null];
}
/** What is on record and what is worked out, for the view a cut is decided in. */
function CutNotes(d) {
  const { season } = d.team, league = leagueAnswer(d.me, 'cutPrices');
  return h('div', { class: 'mx-line' }, h('p', null, h('b', null, 'On record: '), 'salaries, type and length, from MFL’s contract for each player. ', h('b', null, 'Worked out: '), league ? 'release penalties are the league’s own prices; the net figures subtract them from the salary that comes off. ' : 'release penalties by the UPS rules, not yet the league’s own price; the net figures subtract them from the salary that comes off. '),
    h('details', { class: 'fo-how mx-read', 'data-more': 'mx-cuts' }, h('summary', { 'data-fk': 'mx-cuts' }, 'How to read a cut'), h('dl', { class: 'fo-box-d fo-means' }, h('dt', null, 'Release penalty'), h('dd', null, 'What the guarantee still owes, and the season whose cap pays it. That is often not the season whose salary comes off.'), h('dt', null, `Net ${season} to ${season + 2} cap`), h('dd', null, 'What cutting him today does to each season’s room: the salary that stops counting, less a penalty charged to that season. Plus is more room, minus is less.'), h('dt', null, 'Penalty at season’s end'), h('dd', null, 'An estimate of the same penalty once this season is fully paid.'), h('dt', null, 'Total value, guarantee, earned, AAV'), h('dd', null, 'On his contract, and under Change columns. AAV is the one on record. It is never worked out from salaries.'))));
}
const FormNotes = (d) => h('div', { class: 'mx-line' }, h('p', null, `UPS points, ${weeksText(1, d.team.regularThrough)}; Last 4 and Trend run on into the playoffs. Pick one position to see each of its statistics in a column of its own.`),
  h('details', { class: 'fo-how mx-read', 'data-more': 'mx-form' }, h('summary', { 'data-fk': 'mx-form' }, 'How to read these figures'), h('dl', { class: 'fo-box-d fo-means' }, h('dt', null, 'Trend'), h('dd', null, 'His last four games against the ones before. “Up” or “down” means fewer than one in ten of the ways to pick four of his games is that far out. “Not clear” means his other games vary by that much too. It isn’t a forecast.'), h('dt', null, 'Usual range'), h('dd', null, 'Half of his games were in this range, a quarter were lower and a quarter higher. A narrow range is a steadier player. Sorting puts the steadiest first, for how much he scores.'), h('dt', null, 'Main statistics'), h('dd', null, 'From NFL box scores, for each NFL game he has a line in.'), h('dt', null, 'Rank'), h('dd', null, 'His place in total points at his position. A player who missed games can rank low with a high PPG.'))));
/** What a column means, for the ones whose name can't say it all. */
const MEANS = [['Top-12 weeks', 'Weeks he finished in the top 12 at his position, of the regular-season weeks he has a score.'], ['Weekly finishes', 'His place at his position each week. B is his NFL bye.'], ['Contract actions', 'The nearest thing that can still be done with the contract, and how many more there are. A label that is filled in is done; every other one has not happened.'], ['Status', 'MFL’s injury listing, his place on the roster, and a bye this week. “Active” is a roster spot, not a clean bill of health.'], ['Projection', 'MFL’s estimate of his UPS points in that game. A dash means MFL has none. It isn’t a score, and it isn’t xFP.'], ['Matchup rank', 'How much his opponent has given up to his position, a game, in UPS points: “the most” is the most generous of 32. For a defender, the opponent is the other offense.'], ['PPG, Last 4', 'UPS points per game: all season, and his last four games.'], ['Rank', 'His place in total points among everyone at his position.'], ['Release penalty', 'What cutting him now would charge, and the season whose cap it is charged to. His salary comes off as well: that is a different amount, and often a different season.'], ['Net cap, by season', 'What a cut today does to one season’s room: the salary it takes off that season, less a penalty charged to it. A plus means more room. A contract that ends after this season takes no salary off the next one, so only the penalty is left.'], ['Penalty at season’s end', 'The penalty for the same cut once this season is fully paid.'],
  ['Guarantee', 'The part of the contract still owed even if he is cut.'], ['Earned', 'Salary he has already earned under this contract. A cut costs the guarantee less what is earned.'], ['AAV', 'Average annual value: set when a contract is signed or extended, and what an extension is priced from. It isn’t his salary, and a restructure never changes it. Two amounts mean he was extended early: this season’s, then the one the next extension starts from.'], ['Pay rank', 'His place in salary at his position.'], ['Call-ups used', 'How many of a taxi player’s three temporary call-ups are gone.']];
const WhatColumnsMean = () => h('details', { class: 'fo-how' }, h('summary', null, 'What the columns mean'), h('dl', { class: 'fo-box-d fo-means' }, MEANS.map(([k, t]) => [h('dt', null, k), h('dd', null, t)])));
/** Opens the roster with the contract columns showing: what each cut would cost. */
export const showCuts = (d) => { const v = viewOf(d, 'roster'); v.set = CUTS; mine.set('office.columns.roster', null); mine.set('office.set.roster', CUTS); };
/** Opens every contract with one team chosen. */
export const openTeam = (d, id) => { Object.assign(viewOf(d, 'league'), { who: id, pos: 'all', query: '', sort: null }); };
