// Free agents, as approved: who can be had, how often he has been used lately, and one button that bids, adds or says why not. Presets are filters an owner
// chooses, never advice. A bid or an add starts through startAction (kit/act.js); nothing here can send.
import { withExpected } from '../kit/expected.js';
import { XFP_KEYS, XFP_POSITIONS, expectedBook, expectedNotes } from '../../data/expected_points.js';
import { SHARE_NOTE } from '../../data/shares.js';
import {viewState} from '../../core/view_state.js';
import { CHANCES, MERGED, PRODUCTION } from '../../data/football_stats.js';
import { ownOr } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { ownThings, personal } from '../../core/whose.js';
import { nowOr } from '../../data/today.js';
import { DataTable } from '../table/table.js';
import { Button } from '../controls/controls.js';
import { openDialog } from '../dialog/dialog.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerIndex, playerName, matchesPlayer, release } from '../../data/player_index.js';
import { statisticsBook } from '../../data/statistics_model.js';
import { recentWeeks, usageOf, nextBidRun, firstRunFor, lockedAfterDrop, pickupPay, EARLIER_GAMES } from '../../data/market_facts.js';
import { newId } from '../../data/plans.js';
import { POSITIONS, dateLabel, timeLabel, etParts, moneyExact } from '../../format/index.js';
import { csvText } from '../../screens/statistics.js';
import { saveFile } from '../draft/bits.js';
import { openPlayerProfile } from '../player/profile.js';
import { weeksText } from '../standings/as_of.js';
import { StarButton, points, freeAgentScores, watchlist, comparison, COMPARE_LIMIT, InjuryTag } from '../player/parts.js';
import { actionNote, TagNote } from '../kit/act.js';
import { AcquireButton, addsLine, watchAdds, ADD_SALARY } from './add.js';
import { Help, Who } from './bits.js';
import { DEFENSE, rolesOf, partWord } from '../../data/market_finds.js';
import { GAME_NOTE } from '../../data/games.js';
import { beatsUsual } from '../../data/starter_level.js';
import { mymWait } from '../../data/mym_math.js';
import { BOTH_SIDES, FINDS, LISTS, OFFENSE, PROPOSED, QUESTIONS, YOUNG, findFacts } from './finds.js';
import { MymPanel } from './mym_panel.js';
import { etClock } from '../../live/when.js';
import { halfUp, halfUpText } from '../../data/half_up.js';

const SIZE = 50, DAY = 86400;
export const RELEASE_DAYS = 14;
export const FREE_AGENT_VIEWS = Object.freeze([...QUESTIONS, ...LISTS]);
/** The positions a view starts with. An owner can switch any of them on or off. */
const STARTS = { ...Object.fromEntries(Object.entries(FINDS).map(([k, f]) => [k, f.positions])), recent: OFFENSE, linebackers: ['LB'], kickers: ['PK', 'PN'] }, NEED_SCORES = ['recent', 'linebackers', 'kickers'];
/** Weeks against UPS starters at his own position. Each needs the seven games a ranking needs. */
const WEEKS = Object.freeze({ booms: ['Booms more than UPS starters', 'boom', 1], starts: ['Startable more than UPS starters', 'top', 1], steady: ['Busts less than UPS starters', 'bust', -1] });
const none = (text) => h('span', { class: 'muted' }, text);
/** Free agents a UPS team let go in the last two weeks of the move log, newest first. */
export function recentReleases(index, transactions) {
  const last = transactions?.rows[0]?.at; if (!last) return [];
  return index.players.filter((p) => !p.franchiseId).map((p) => ({ player: p, move: release(p) })).filter((x) => x.move && x.move.at >= last - RELEASE_DAYS * DAY).sort((a, b) => b.move.at - a.move.at || a.player.id.localeCompare(b.player.id));
}
const byName = (a, b) => (a.name ?? '￿').localeCompare(b.name ?? '￿') || a.id.localeCompare(b.id, 'en', { numeric: true });
/** Highest first. Nobody without a figure is ever ahead of someone with one. Level players go by regular-season points per game, then by name. */
const highFirst = (value) => (a, b) => { const x = value(a), y = value(b); return x === y ? (b.ppg ?? -Infinity) - (a.ppg ?? -Infinity) || byName(a, b) : x === null ? 1 : y === null ? -1 : y - x; };
/** The players in one plain list. Three of them need scores in the last four weeks (`least` of them); the rest show everyone who fits. sort: a figure's name, or a function that reads it. */
export function freeAgentView(index, view, { positions = null, query = '', watched = new Set(), releases = [], sort = 'recentPPG', least = 1, everyone = false } = {}) {
  const gone = new Set(releases.map((x) => x.player.id)), at = positions ?? (view === 'linebackers' || view === 'kickers' ? STARTS[view] : null);
  const keep = (p) => (view === 'every' ? true : view === 'watch' ? watched.has(p.id) : view === 'released' ? gone.has(p.id) : p.recentGames >= least);
  const list = index.players.filter((p) => (everyone || !p.franchiseId) && keep(p) && (!at || at.includes(p.pos)) && matchesPlayer(p, query));
  return list.sort(sort === 'name' ? byName : highFirst(typeof sort === 'function' ? sort : (p) => p[sort]));
}
/** "Fri 9 AM run" */
const runWords = (at) => { const { h: hour, min } = etParts(at * 1000), clock = timeLabel(at * 1000).replace(min === '00' ? ':00' : '', '').replace(' ET', ''); return `${dateLabel(at * 1000).slice(0, 3)} ${hour === null ? '' : clock} run`; };
const runDay = (at) => `${dateLabel(at * 1000)}, ${timeLabel(at * 1000).replace(':00', '').replace(' ET', '')} run`;

export function FreeAgents(snapshot, franchiseId) {
  const index = playerIndex(snapshot), watch = watchlist(franchiseId), releases = recentReleases(index, snapshot.transactions), releaseOf = new Map(releases.map((x) => [x.player.id, x.move])), usage = usageOf(statisticsBook(), index), parts = rolesOf(statisticsBook(), index), kept = new Map(), roles = parts && ((p) => { if (!kept.has(p.id)) kept.set(p.id, parts(p)); return kept.get(p.id); }), shares = new Map(), shareOf = (p) => { if (!shares.has(p.id)) shares.set(p.id, usage?.(p).share ?? null); return shares.get(p.id); };
  const compare = comparison(franchiseId), mine = ownThings(store), taste = personal(store), viewsKey = `market.views.${franchiseId}`, now = nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000, seasonEnd = snapshot.calendar?.rows.find((r) => r.season === index.season && r.key === 'finals')?.start ?? null, lastDay = seasonEnd ? Date.parse(seasonEnd) / 1000 + 5 * DAY : Infinity;
  const { run, closes } = nextBidRun(snapshot, now), over = run === null, weeks = recentWeeks(index.through), weeksWord = weeksText(...weeks), figure = (p, k) => (k === 'share' ? shareOf(p) : roles?.(p)[k] ?? null);
  // News that arrives while somebody is using the list waits until they have left it, so nothing under a finger or the keyboard moves.
  let pending = false; const draws = () => { if (!result.isConnected) { pending = false; return; } if (result.contains(document.activeElement)) { result.addEventListener('focusout', () => setTimeout(draws), { once: true }); return; } pending = false; refresh(); };
  let adds = null; const news = () => { if (!pending) { pending = true; queueMicrotask(draws); } }, ageNow = () => { const v = Number(taste.get('market.young.age', YOUNG.age)); return v >= YOUNG.from && v <= YOUNG.to ? v : YOUNG.age; };
  const facts = findFacts({ snapshot, index, franchiseId, roles, onNews: news, when: () => ({ now, run, closes, adds }), youngAge: ageNow });
  const keptList = viewState('market:free-agents', { view: 'recent', active: undefined, positions: new Set(OFFENSE), query: '', sort: 'recentPPG', dir: 'desc', weeks: 'any', least: 2, everyone: false, comparing: compare.size > 0, week: null, shown: SIZE }), state = keptList.now;
  let mym = null, shown = state.shown, buttons = [], list = [];
  const result = h('div', { class: 'fo-results' }), count = h('p', { role: 'status', class: 'mk-count', tabindex: '-1' }), more = h('div', { class: 'player-more' }), foot = h('div', { class: 'mk-foot' }), beside = h('div', { class: 'mk-beside' }), panel = h('div', { class: 'mk-panel' }), compareBtn = h('button', { type: 'button', class: 'mk-chip', on: { click: () => { state.comparing = !state.comparing; refresh(); } } });
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => { result.querySelectorAll('[data-star]').forEach((b) => { const on = watch.has(b.dataset.star); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', String(on)); }); } });

  // ---------- the one button ----------
  const note = h('p', { class: 'mk-dim', id: 'market-bid-note' }), say = () => { note.textContent = [actionNote(franchiseId), addsLine(adds)].filter(Boolean).join(' '); }; say();
  watchAdds((r) => { adds = r; buttons.forEach((b) => b.set(r)); say(); if (r.state === 'ready') news(); });   // who can be added right now changes the first week he could play
  /** The league's own answer always wins. Until there is one, a player just let go is Locked by the league's rule, the same for every team. */
  const lockOf = (p) => { const m = release(p); return m && adds?.state !== 'ready' && lockedAfterDrop(m.at, now) ? firstRunFor(m.at) : null; };
  function act(p) {
    if (p.franchiseId) return h('span', { class: 'mk-act' }, h('span', { class: 'ulab mk-roster' }, 'On a UPS roster'), h('small', { class: 'mk-dim' }, franchiseById(p.franchiseId)?.name));
    const until = lockOf(p), when = h('small', { class: 'mk-dim mk-run' }), b = AcquireButton({ snapshot, franchiseId, player: p, describedBy: 'market-bid-note', className: 'ubtn sm mk-go', read: adds }), lock = h('span', { class: 'ulab mk-lock' }, 'Locked'), box = h('span', { class: 'mk-act' });
    const draw = (r) => { const held = r?.state !== 'ready' && until, at = r?.state === 'ready' ? r.data.nextRunAt : run, kind = b.node.textContent; b.node.dataset.kind = kind; when.textContent = held ? (state.view === 'released' ? '' : `until ${runWords(until)}`) : kind === 'Bid' && at && !over ? runWords(at) : ''; box.replaceChildren(...(held ? [lock, when] : [b.node, b.reason, when])); };
    buttons.push({ set: (r) => { b.set(r); draw(r); } }); draw(adds); return box;
  }

  // ---------- columns ----------
  const pair = (games, ppg) => (games ? h('span', { class: 'market-period' }, h('span', { class: 'muted' }, `${games} · `), h('strong', null, points(ppg))) : none('None')), dash = (why) => h('span', { class: 'muted' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, why)), away = () => none('Not available');
  const pct = (v) => `${Math.round(v * 100)}%`, one = (v) => (v === null ? null : halfUp(v));
  const opps = (p, alone = false) => { if (!roles) return away(); const { now: n, change } = roles(p), by = alone ? null : one(change); return n === null ? dash('Not counted') : h('span', { class: 'market-period', title: `${halfUpText(n)} ${partWord(p.pos)} a game` }, halfUpText(n), by === null ? null : [' ', h('span', { class: by > 0 ? 'mk-up' : 'muted' }, `${by > 0 ? '+' : by < 0 ? '−' : ''}${halfUpText(Math.abs(by))}`)], DEFENSE.includes(p.pos) ? h('small', null, ' tackles') : null); };
  const short = (a, b) => (b < a ? 'none yet' : a === b ? `Wk ${a}` : `Wk ${a}–${b}`);   // the season's figures stop with the regular season and the recent ones run on into the playoffs
  const EVERY = [
    { key: 'recentPPG', value: (p) => p.recentPPG, label: 'Recent', sub: `${short(...weeks)} · games · PPG`, num: true, render: (p) => pair(p.recentGames, p.recentPPG), csv: [['Recent games', (p) => p.recentGames], ['Recent PPG', (p) => one(p.recentPPG)]] },
    { key: 'ppg', value: (p) => p.ppg, label: 'Season', sub: `${short(1, index.regularThrough)} · games · PPG`, num: true, render: (p) => pair(p.games, p.ppg), csv: [['Season games', (p) => p.games], ['Season PPG', (p) => one(p.ppg)]] },
    { key: 'rank', label: 'Rank', sub: 'season, position', num: true, fit: 2, render: (p) => (p.pointsRank ? p.pos + p.pointsRank.rank : none('no rank')), csv: [['Season rank at position', (p) => p.pointsRank?.rank ?? null]] },
    { key: 'now', value: (p) => figure(p, 'now'), label: 'Opportunities/G', sub: 'recent · change', alone: 'recent', num: true, fit: 1, render: (p) => opps(p, shows().includes('change')), csv: [['Opportunities per game, recent', (p) => one(figure(p, 'now'))], ['Change', (p) => one(figure(p, 'change'))]] },
    { key: 'share', value: (p) => figure(p, 'share'), label: 'Target share', sub: 'recent', num: true, fit: 1, render: (p) => { if (!usage) return away(); const v = figure(p, 'share'); return v === null ? dash('Not counted') : pct(v); }, csv: [['Target share, recent', (p) => { const v = figure(p, 'share'); return v === null ? null : pct(v); }]] },
    { key: 'points', value: (p) => p.points, extra: true, label: 'Points', sub: 'season', num: true, fit: 3, render: (p) => (p.points === null ? none('None') : points(p.points)), csv: [['Season points', (p) => p.points]] }];
  // One catalog for every list: the plain columns, and the ones the ready-made lists open with. A position's own figures join when it is the only one on show.
  const REST = ['projected', 'age', 'exp', 'draft', 'change', 'hits', 'passes', 'spot', 'away', 'depth', 'mine', 'nx', 'mu', 'stw', 'cboom', 'cstart', 'cbelow', 'cbust', 'gms', 'avl', 'tr', 'con', 't12', 'xfp', 'ef', 'main', ...new Set([...Object.values(CHANCES), ...Object.values(PRODUCTION)].flat())];
  let made = null; const catalog = () => { const pos = state.positions.size === 1 ? [...state.positions][0] : 'all', wk = facts.aboutWeek().week; if (made?.pos !== pos || made.wk !== wk) made = { pos, wk, by: new Map([...EVERY.map((c) => [c.key, c]), ...[...facts.columns(pos)].map(([key, c]) => [key, { key, ...c }])]) }; return made.by; };
  const onlyDefense = () => state.positions.size > 0 && [...state.positions].every((p) => DEFENSE.includes(p)), usual = (view = state.view) => (onlyDefense() ? FINDS[view]?.defense : state.positions.size === 1 ? FINDS[view]?.alone : null) ?? FINDS[view]?.cols ?? EVERY.filter((c) => !c.extra).map((c) => c.key), columnsKey = (view = state.view) => (FINDS[view] ? `market.columns.${view}` : 'market.columns');
  const shows = () => { const v = taste.get(columnsKey(), null), all = catalog(); return (Array.isArray(v) ? [...new Set(v.map((k) => (k === 'key' ? 'main' : MERGED[k] ?? k)))] : usual()).filter((k) => all.has(k)); }, visible = () => withExpected(shows()).map((k) => catalog().get(k));
  const valueOf = (key) => (key === 'name' ? (p) => p.name ?? null : key === 'games' ? (p) => p.games : key === 'change' ? (p) => figure(p, 'change') : catalog().get(key)?.value);
  const name = { key: 'name', label: 'Player', id0: true, value: (p) => p.name ?? null, render: (p) => { const wait = state.view === 'mym' && run !== null ? mymWait(p, franchiseId, run) : null; return wait === null ? Who(p, open) : [Who(p, open), h('small', { class: 'mk-dim mk-wait' }, `This team let him go. He has to go unclaimed in the ${dateLabel(wait * 1000)} run before it could give him an MYM.`)]; } }, star = { key: 'watch', label: h('span', { role: 'img', 'aria-label': 'Watchlist' }, '☆'), render: (p) => StarButton(p, watch, () => { if (state.view === 'watch') { refresh(); count.focus(); } }) };
  const tick = { key: 'pick', label: h('span', { class: 'sr-only' }, 'Compare'), render: (p) => h('input', { type: 'checkbox', class: 'mk-pick', checked: compare.has(p.id), disabled: !compare.has(p.id) && compare.full, 'aria-label': `Compare ${playerName(p)}`, on: { change: (e) => { if (e.target.checked) compare.add(p.id); else compare.remove(p.id); refresh(); result.querySelector(`[aria-label="${CSS.escape(`Compare ${playerName(p)}`)}"]`)?.focus(); } } }) };
  const action = { key: 'action', label: ownOr(franchiseId, 'Action for your team', 'Action'), sub: 'the league’s answer', render: act };
  const gone = (p) => releaseOf.get(p.id), was = (p) => { const pay = pickupPay(p); return pay ? h('span', { class: 'mk-was' }, `${moneyExact(pay.amount ?? ADD_SALARY)} when added`, h('span', null, 'terms ', h('span', { class: 'mk-nv' }, 'Not verified'))) : h('span', { class: 'mk-nv' }, 'Not verified'); };
  const window = (p) => { const first = firstRunFor(gone(p).at); return first > lastDay ? none('After the season') : first <= now ? `Since ${runDay(first)}` : runDay(first); };
  const releasedColumns = [{ ...name, render: (p) => Who(p, open, false) }, { key: 'pos', label: 'Position', render: (p) => p.pos }, { key: 'from', label: 'Released by', render: (p) => h('span', { class: 'mk-from' }, franchiseById(gone(p).franchiseId)?.name, gone(p).franchiseId === franchiseId ? h('small', { class: 'mk-dim' }, 'you') : null) }, { key: 'when', label: 'Release time', render: (p) => (gone(p).kind === 'blindBid' ? runDay(gone(p).at) : `${dateLabel(gone(p).at * 1000)}, ${timeLabel(gone(p).at * 1000)}`) },
    { key: 'was', label: 'Previous contract', fit: 2, render: was }, { key: 'action', label: 'Acquisition eligibility', sub: ownOr(franchiseId, 'for your team', 'the league’s answer'), render: act }, { key: 'window', label: 'Next eligible window', fit: 3, render: window }, { key: 'stats', label: 'Available stats', sub: 'season games · PPG', num: true, fit: 1, render: (p) => pair(p.games, p.ppg) }];
  // On a phone the button comes right after the name, so nobody has to scroll sideways to bid.
  /** Where each fact goes when a phone lists the players one under another. */
  const PHONE = { pick: 'lead', watch: 'lead', name: 'name', action: 'under', stats: 'figure', when: 'under' }, placeOf = (key) => PHONE[key] ?? (state.view === 'released' ? undefined : key === (FINDS[state.view]?.figure ?? 'recentPPG') ? 'figure' : 'under');
  const phone = globalThis.innerWidth < 600, columns = () => { const lead = [state.comparing ? tick : null, star, name].filter(Boolean), rest = visible(); return state.view === 'released' ? (phone ? [releasedColumns[0], releasedColumns[5], ...releasedColumns.filter((_, i) => i && i !== 5)] : releasedColumns) : phone ? [...lead.filter((c) => c === tick), name, action, star, ...rest] : globalThis.innerWidth < 1100 ? [...lead, action, ...rest] : [...lead, ...rest, action]; };   // a tablet can't fit every column, so the button isn't one of those off to the side

  // ---------- the list ----------
  /** By one figure, highest first unless turned round. Nobody without it is ever ahead of someone with it, either way. */
  /** Next man up: players the chart already lists as starters come before the possible ones, whatever the order. */
  const lead = () => (state.view === 'out' ? (p) => (facts.listed(p) ? 0 : 1) : undefined);
  const inOrder = (rows) => { const v = valueOf(state.sort) ?? ((p) => p.recentPPG), same = catalog().get(state.sort)?.ties, way = state.dir === 'asc' ? 1 : -1, firsts = lead() ?? (() => 0); return rows.sort((a, b) => { const x = v(a), y = v(b), z = firsts(a) - firsts(b); if (z) return z; return x === null || y === null ? (x === y ? byName(a, b) : x === null ? 1 : -1) : (typeof x === 'string' ? x.localeCompare(y) : x - y) * way || same?.(a, b) || (b.ppg ?? -Infinity) - (a.ppg ?? -Infinity) || byName(a, b); }); };
  const group = () => (state.everyone ? 'players' : 'available players'), whole = () => state.positions.size === POSITIONS.length;
  const kindWords = () => { const on = [...state.positions]; return on.length === OFFENSE.length && OFFENSE.every((p) => on.includes(p)) ? group().replace('players', 'offensive players') : whole() ? group() : `${group()} at ${POSITIONS.filter((p) => on.includes(p)).join(', ') || 'no position'}`; };
  const whySum = h('summary'), whyText = h('p'), whyBox = h('details', { class: 'mk-why' }, whySum, whyText);
  function refresh() {
    if (XFP_KEYS.includes(state.sort) && !visible().some((c) => c.key === state.sort)) { state.sort = FINDS[state.view]?.sort ?? 'recentPPG'; state.dir = 'desc'; }   // never in the order of figures that have left the list
    keptList.put({ ...state, shown });
    buttons = []; made = null; const at = whole() ? null : [...state.positions], options = { positions: at, query: state.query, watched: watch.ids(), releases, least: state.least, everyone: state.everyone }, find = FINDS[state.view], bare = (p) => (state.everyone || !p.franchiseId) && (!at || at.includes(p.pos));
    facts.start(index.players.filter((p) => !p.franchiseId && bare(p) && p.team && (p.recentGames || p.projected !== null)), state.week);
    const could = (p) => bare(p) && matchesPlayer(p, state.query), waiting = state.view === 'young' ? facts.ages(index.players.filter((p) => could(p) && facts.playing(p))) : 0;
    list = find ? index.players.filter((p) => could(p) && facts.keep(state.view, p)) : freeAgentView(index, state.view, options); const weeks_ = WEEKS[state.weeks]; if (weeks_) list = list.filter((p) => beatsUsual(p, index, weeks_[1], weeks_[2])); if (state.view !== 'released') inOrder(list);
    // Listed by position, the same for every owner; inside a position the latest release comes first.
    if (state.view === 'released') list.sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || gone(b).at - gone(a).at || byName(a, b));
    if (state.view !== 'young' && shows().some((k) => ['age', 'exp', 'draft'].includes(k))) facts.ages(['age', 'exp'].includes(state.sort) ? list : list.slice(0, shown));   // any list can show ages: it asks for the players on the page, or for all of them when they set the order
    const rows = list.slice(0, shown), pool = index.players.filter(bare).length, n = (v) => v.toLocaleString('en-US'), first = list.length > rows.length ? ` First ${rows.length} shown.` : '', many = h('b', null, `${n(list.length)} ${list.length === 1 ? 'player' : 'players'}`);
    const hurt = state.view === 'out' && list.length ? ` ${n(list.filter(facts.listed).length)} listed as starters come first, ${n(list.filter((p) => !facts.listed(p)).length)} possible.` : '', tackles = ['increase', 'out'].includes(state.view) && [...state.positions].some((p) => DEFENSE.includes(p)) ? ' Snap counts aren’t in this copy, so a defender’s role is his tackles, which are results and not playing time.' : '';
    const chosen = POSITIONS.filter((p) => state.positions.has(p)), spots = !phone || !find || whole() ? '' : chosen.length > 4 ? ` at ${chosen.length} of ${POSITIONS.length} positions` : ` at ${chosen.join(', ')}`, one = chosen.length === 1 && state.view === 'eff' && expectedBook() && XFP_POSITIONS.includes(chosen[0]) ? expectedNotes(chosen, index).slice(0, -1).join(' ') : '', why = [find?.why, one, tackles.trim(), state.view === 'now' ? weekWhy() : ''].filter(Boolean).join(' ');   // a phone keeps the positions behind Filters, so the line says them
    whyText.textContent = why; whyBox.hidden = !why; whySum.textContent = state.view === 'now' && facts.aboutWeek().week !== null ? `Why Week ${facts.aboutWeek().week}` : 'About this list';
    count.replaceChildren(...(state.view === 'released' ? [many, ` released by a UPS team in the last ${RELEASE_DAYS} days. Facts only, the same for every owner, listed by position.${first} `]
      : state.view === 'now' ? [many, spots, ...weekWords(find.about), first] : find ? [many, spots, '. ', find.about, state.view === 'mym' ? TagNote('span', null, ' ') : '', hurt, waiting ? ` Reading birth dates for ${n(waiting)} more.` : '', first] : [h('b', null, `${n(list.length)} of ${n(pool)}`), ` ${kindWords()}${state.view === 'watch' ? ' on your watchlist' : NEED_SCORES.includes(state.view) ? ` with an MFL score in ${state.least === 4 ? 'all' : state.least === 1 ? 'any' : `${state.least}+`} of the last four NFL weeks` : ''}.${first}`]));
    drawPick();
    const split = shows().includes('change'), cols = columns().map((c) => ({ ...c, sub: split && c.alone ? c.alone : c.sub, phone: placeOf(c.key), sortable: state.view !== 'released' && Boolean(c.value), sortValue: c.value }));
    if (state.view === 'mym') { mym ??= MymPanel({ index, franchiseId, run, positions: () => state.positions }); mym.draw(); } panel.replaceChildren(...(state.view === 'mym' ? [mym.node] : []));
    result.replaceChildren(rows.length ? DataTable({ caption: 'Free agent list', tableClass: `market-ledger${state.view === 'released' ? ' mk-released' : ''}`, columns: cols, sort: state.view !== 'released' && cols.some((c) => c.key === state.sort && c.sortable) ? { key: state.sort, dir: state.dir } : undefined, first: lead(), onSort: (x) => { state.sort = x.key; state.dir = x.dir; shown = SIZE; refresh(); (result.querySelector(`.sortbtn[data-k="${CSS.escape(x.key)}"]`)?.offsetParent ? result.querySelector(`.sortbtn[data-k="${CSS.escape(x.key)}"]`) : result.querySelector('.dt-order select'))?.focus(); }, rows, mineKey: (p) => state.comparing && compare.has(p.id) }) : h('p', { class: 'muted market-empty' }, state.view === 'watch' && !state.query ? 'No players saved yet. Use the star next to a player to keep him here.' : ['increase', 'out'].includes(state.view) && !roles ? 'This needs NFL box scores, which aren’t available here.' : state.view === 'front' && facts.chart() !== 'ready' && facts.chart() !== 'stale' ? (facts.chart() === 'loading' ? 'Reading ESPN’s depth charts…' : 'This needs ESPN’s depth charts, which aren’t available here.') : state.view === 'now' && facts.aboutWeek().week === null ? nobodyWords() : waiting ? 'Players appear here as their birth dates are read.' : 'No players match. Turn on more positions, or try “Every free agent” to search the whole list.'));
    more.replaceChildren(...(list.length > rows.length ? [Button({ label: `Show ${Math.min(SIZE, list.length - rows.length)} more`, onClick: () => { const from = shown; shown += SIZE; refresh(); result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus(); } })] : []));
    foot.replaceChildren(...(state.view === 'released' ? [h('span', { class: 'mk-dim' }, 'Locked until the first run more than 24 hours after the release (league rule).'), Help(['It shows players a UPS team let go in the last two weeks who are still free. The list isn’t a ranking.', 'Previous contract is what the team that let him go paid when it picked him up this season. A player it already had, or traded for, reads Not verified.', 'A player whose game has kicked off waits for the next Thursday run, whatever this list says.', 'First-come adds never lift the lock. Only a blind-bid run does.'], 'About this filter')]
      : [h('span', { class: 'mk-dim' }, `Opportunities/G = carries plus targets per game. Recent = NFL ${weeksWord[0].toLowerCase()}${weeksWord.slice(1)}.`), Help([`Every figure is from the ${index.season} season. Season is ${weeksText(1, index.regularThrough)}, the regular season.${weeks[1] > index.regularThrough ? ' Recent includes playoff weeks, so it can count more games.' : ''} ${freeAgentScores(index) ?? 'Games and ranks count only weeks a player was on a UPS active roster, so most free agents have none.'} A missing score is not a zero.`,
        usage ? `Opportunities are throws and carries for a quarterback, kicks tried for a kicker and punts for a punter. The change compares with ${usage.from > 1 ? weeksText(1, usage.from - 1) : 'earlier weeks'} and is blank with fewer than ${EARLIER_GAMES} earlier games.` : 'Opportunities and target share aren’t available here.', usage && (usage.from !== weeks[0] || usage.to !== weeks[1]) ? `The box scores here cover ${weeksText(usage.from, usage.to)}.` : null,
        GAME_NOTE, 'Target share is over the recent weeks. '+SHARE_NOTE, 'The lists are filters you choose, not recommendations. Checked on 2021 to 2025 free agents, season PPG was the best single guide to the weeks ahead and to the next season. For RB, WR and TE, opportunities per game added a little to it. A growing role, startable weeks and age did not beat it on their own.', 'Starters in a slump mostly won back about half of what they had lost, whether or not their chances held.', 'Snap counts aren’t available here.', 'Projected is MFL’s estimate for the first week a pickup could play in. It isn’t a score, and a week with none says so instead of borrowing another week’s.', 'A depth chart says who is listed first today. It doesn’t say when that changed.'], 'About these columns')]).filter(Boolean));
    compareBtn.textContent = compare.size ? `Compare (${compare.size})` : 'Compare'; compareBtn.setAttribute('aria-pressed', String(state.comparing)); beside.replaceChildren(...(state.comparing ? Compare() : [])); paint();
  }
  /** The picked players side by side: facts, no winner. */
  function Compare() {
    const picked = compare.ids().map((id) => index.byId.get(id)).filter(Boolean); if (!picked.length) return [h('p', { class: 'mk-dim' }, `Tick up to ${COMPARE_LIMIT} players to compare them here.`)];
    const cells = [['Position · NFL team', (p) => [p.pos, p.team ?? 'No NFL team'].filter(Boolean).join(' · ')], ['Injury', (p) => (p.injury ? InjuryTag(p) : 'None listed')], ['Season games · PPG', (p) => pair(p.games, p.ppg)], ['Rank, season, position', (p) => EVERY.find((c) => c.key === 'rank').render(p)], [`Recent games · PPG (${weeksWord})`, (p) => pair(p.recentGames, p.recentPPG)], ['Opportunities/G, recent · change', (p) => opps(p)], ['Offensive snaps, recent', away], ['Target share, recent', (p) => EVERY.find((c) => c.key === 'share').render(p)], ['Action for your team', act]];
    return [h('div', { class: 'mk-h-row' }, h('h3', { class: 'mk-h' }, `Compare · ${picked.length} ${picked.length === 1 ? 'player' : 'players'} `, h('span', { class: 'mk-h-m' }, 'facts side by side, no winner picked')), h('a', { class: 'mk-link', href: '#/players/compare' }, 'Open in Players'), h('button', { type: 'button', class: 'mk-link', on: { click: () => { compare.clear(); refresh(); compareBtn.focus(); } } }, 'Clear')),
      DataTable({ caption: 'Compared players', tableClass: 'dt-text mk-cmp', rows: cells.map(([label, f]) => ({ label, f })), columns: [{ key: 'label', label: h('span', { class: 'sr-only' }, 'Measure'), id0: true }, ...picked.map((p) => ({ key: `p${p.id}`, label: playerName(p), render: (r) => r.f(p) }))] })];
  }

  // ---------- the week a pickup could play in, and the one choice a list has ----------
  const picker = h('div', { class: 'mk-choice', role: 'group', 'aria-label': 'This list' }), seg = (label, on, go, key) => h('button', { type: 'button', class: 'mk-chip', 'aria-pressed': String(on), dataset: { pick: key }, on: { click: () => { go(); picker.querySelector(`[data-pick="${key}"]`)?.focus(); } } }, label);
  /** Why this week: the league's own answer when adds are open, otherwise the next run. Then how fresh the projections are, or that there are none. */
  function weekWords(order) {
    const w = facts.aboutWeek(); if (w.week === null) return ['.']; const wk = `Week ${w.week}`;
    return [' for ', h('b', null, wk), '. ', w.projections === 'here' ? `${order}${w.readAt ? `, read ${etClock(w.readAt)}` : ''}.` : w.projections === 'loading' ? `Reading MFL’s ${wk} projections…` : h('b', null, `MFL’s ${wk} projections are unavailable here, so the order is season PPG.`)];
  }
  const addsNow = (w) => { const here = w.choices.find((x) => x.week === w.week); return Boolean(here?.adds) && here.adds === here.players; };
  function weekWhy() {
    const w = facts.aboutWeek(); if (w.week === null) return '';
    return [addsNow(w) ? 'A first-come add before his kickoff could play in it.' : `It is the first week a pickup could play in: the next run is ${runDay(adds?.state === 'ready' && adds.data.nextRunAt ? adds.data.nextRunAt : run).replace(' run', '')}.`, w.sooner && adds?.state !== 'ready' ? 'Whether anyone can be added before then isn’t known here.' : '', w.sure ? '' : 'Kickoff times aren’t here, so a game before the run can’t be ruled out.',
      'A player MFL gives no projection says None from MFL, not zero. He is compared with nobody and comes after everyone who has one.'].filter(Boolean).join(' ');
  }
  const nobodyWords = () => { const w = facts.aboutWeek(); return w.games === 'loading' ? 'Reading the NFL schedule…' : w.games === 'none' ? 'This needs the NFL schedule, which isn’t available here.' : `Nobody picked up now could play again in ${index.season}.`; };
  function drawPick() {
    const w = facts.aboutWeek(), again = () => { shown = SIZE; refresh(); }, parts = state.view === 'now' && w.choices.length > 1 ? w.choices.slice(0, 2).map((x) => seg(`Week ${x.week} · ${x.adds === x.players ? 'add now' : 'next run'}`, x.week === w.week, () => { state.week = x.week; again(); }, `w${x.week}`))
      : BOTH_SIDES[state.view] ? [['Offense', FINDS[state.view].positions], ['Defense', DEFENSE]].map(([label, on]) => seg(label, on.length === state.positions.size && on.every((p) => state.positions.has(p)), () => { state.positions = new Set(on); again(); }, label))
      : state.view === 'young' ? [h('label', { for: 'market-age', class: 'mk-chip mk-chip-menu' }, h('span', { class: 'mk-chip-k' }, 'Age up to'), h('select', { id: 'market-age', on: { change: (e) => { taste.set('market.young.age', Number(e.target.value)); again(); picker.querySelector('select')?.focus(); } } }, Array.from({ length: YOUNG.to - YOUNG.from + 1 }, (_, i) => h('option', { value: YOUNG.from + i, selected: ageNow() === YOUNG.from + i }, String(YOUNG.from + i)))))] : [];
    picker.replaceChildren(...parts); picker.hidden = !parts.length;
  }

  // ---------- views and filters ----------
  const change = (fn) => (v) => { fn(v); shown = SIZE; refresh(); };
  const saved = () => { const v = mine.get(viewsKey, []); return Array.isArray(v) ? v.filter((x) => typeof x?.id === 'string' && typeof x.name === 'string' && Array.isArray(x.positions) && [...FREE_AGENT_VIEWS.map(([k]) => k), 'watch'].includes(x.view)) : []; };
  const pickView = change((v) => { state.view = v; state.positions = new Set(STARTS[v] ?? POSITIONS); state.sort = FINDS[v]?.sort ?? 'recentPPG'; state.dir = 'desc'; state.weeks = 'any'; state.week = null; state.active = v; });
  const useSaved = change((x) => { Object.assign(state, { view: x.view, positions: new Set(x.positions.filter((p) => POSITIONS.includes(p))), sort: typeof x.sort === 'string' ? x.sort : 'recentPPG', dir: x.dir === 'asc' ? 'asc' : 'desc', weeks: Object.hasOwn(WEEKS, x.weeks ?? '') ? x.weeks : 'any', least: [1, 2, 3, 4].includes(x.least) ? x.least : 2, everyone: x.everyone === true, active: x.id }); });
  const side = h('aside', { class: 'market-side mk-views', 'aria-label': 'Saved views' }), item = (key, label, go) => h('button', { type: 'button', class: 'market-preset', dataset: { view: key }, 'aria-pressed': 'false', on: { click: go } }, label);
  // On a phone everything that narrows the list is behind one button, so the list starts right under its name.
  const keep = h('span', { class: 'mk-keep' }), filtersBtn = h('button', { type: 'button', class: 'mk-chip', id: 'market-filters', 'aria-expanded': 'false', 'aria-controls': 'market-filter-box', on: { click: () => { strip.hidden = !strip.hidden; filtersBtn.setAttribute('aria-expanded', String(!strip.hidden)); } } }, 'Filters ▾');
  function drawSide(focus) {
    const words = ([v, label]) => label + (v === 'released' ? ` (${releases.length})` : ''), one = (x) => item(x[0], words(x), () => pickView(x[0])), save = h('button', { type: 'button', class: 'mk-link', dataset: { save: '1' }, on: { click: (e) => keepView(e.currentTarget) } }, '+ Save this view');
    const cut = (x) => h('button', { type: 'button', class: 'mk-x', 'aria-label': `Remove the view ${x.name}`, on: { click: () => { mine.set(viewsKey, saved().filter((y) => y.id !== x.id)); drawSide('[data-save]'); paint(); } } }, '×');
    if (phone) {
      const option = ([v, label]) => h('option', { value: v }, label), here = state.active === undefined ? 'recent' : state.active;
      const pick = h('select', { class: 'field mk-pickview', id: 'market-view', 'aria-label': 'List', on: { change: (e) => { const x = saved().find((y) => y.id === e.target.value); if (x) useSaved(x); else pickView(e.target.value); drawSide('#market-view'); } } }, here === null ? h('option', { value: '' }, 'Your filters') : null, h('optgroup', { label: 'Questions' }, QUESTIONS.map(option)), h('optgroup', { label: 'Lists' }, [...LISTS.map((x) => [x[0], words(x)]), ['watch', 'Watchlist']].map(option)), saved().length ? h('optgroup', { label: 'Yours' }, saved().map((x) => option([x.id, x.name]))) : null);
      pick.value = here ?? ''; const own_ = saved().find((x) => x.id === here); side.replaceChildren(pick, ...(own_ ? [cut(own_)] : []), filtersBtn); keep.replaceChildren(save);
    } else {
      const lists = [...LISTS.map((x) => [x[0], words(x)]), ['watch', 'Watchlist']], here = state.active === undefined ? 'recent' : state.active, own_ = saved().find((x) => x.id === here), listed = lists.some(([v]) => v === here) || Boolean(own_), option = ([v, label]) => h('option', { value: v }, label);
      const pick = h('select', { class: 'mk-morelists', id: 'market-view', 'aria-label': 'Other lists', dataset: { on: String(listed) }, on: { change: (e) => { if (!e.target.value) return; const x = saved().find((y) => y.id === e.target.value); if (x) useSaved(x); else pickView(e.target.value); drawSide('#market-view'); } } }, h('option', { value: '' }, 'More lists'), h('optgroup', { label: 'Lists' }, lists.map(option)), saved().length ? h('optgroup', { label: 'Yours' }, saved().map((x) => option([x.id, x.name]))) : null);
      pick.value = listed ? here : ''; side.replaceChildren(h('div', { class: 'mk-asks', role: 'group', 'aria-label': 'Find' }, QUESTIONS.map(one), pick, own_ ? cut(own_) : null, save));
    }
    if (focus) side.querySelector(focus)?.focus();
  }
  function keepView(opener) {
    const field = h('input', { class: 'field', id: 'market-view-name', maxlength: 40 }), wrong = h('p', { class: 'bid-error', role: 'alert' });
    const box = openDialog({ title: 'Save this view', returnFocus: opener, initial: '#market-view-name', body: h('div', { class: 'bid-sheet' }, h('label', { class: 'fo-field', for: 'market-view-name' }, 'Name', field), h('p', { class: 'muted' }, 'It keeps these filters and this order in this browser. Only you see it.'), wrong),
      actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Save view', variant: 'pri', keepOpen: true, onClick: () => { const label = field.value.trim(); if (!label) { wrong.textContent = 'Give the view a name.'; return field.focus(); } const x = { id: newId(), name: label, view: state.view, positions: [...state.positions], sort: state.sort, dir: state.dir, weeks: state.weeks, least: state.least, everyone: state.everyone }; const kept = mine.set(viewsKey, [...saved(), x].slice(-12)); if (!kept) { wrong.textContent = 'This browser won’t keep it.'; return null; } state.active = x.id; box.close('go'); drawSide(`[data-view="${x.id}"]`); return paint(); } }] });
  }
  const chips = POSITIONS.map((p) => h('button', { type: 'button', class: 'mk-chip', dataset: { value: p }, on: { click: () => change(() => { if (!state.positions.delete(p)) state.positions.add(p); state.active = null; })() } }, p));
  const select = (id, label, options, go) => { const node = h('select', { id, on: { change: (e) => go(e.target.value) } }, options.map(([v, t]) => h('option', { value: v }, t))); return { node, box: h('label', { class: 'mk-chip mk-chip-menu', for: id }, h('span', { class: 'mk-chip-k' }, label), node) }; };
  const who = select('market-who', 'Players', [['free', 'Available to you'], ['all', 'Every player']], change((v) => { state.everyone = v === 'all'; state.active = null; })), least = select('market-recent', 'Recent', [2, 3, 4, 1].map((n) => [n, `${weeksWord[0].toLowerCase()}${weeksWord.slice(1)} · ${n === 4 ? 'all 4' : `${n}+`} ${n === 1 ? 'game' : 'games'}`]), change((v) => { state.least = Number(v); state.active = null; }));
  const weeksBox = select('market-weeks', 'Weeks', [['any', 'Any'], ...Object.entries(WEEKS).map(([k, [t]]) => [k, t])], change((v) => { state.weeks = v; state.active = null; }));
  // Typing a name searches the whole free-agent list, whichever view is open, so a player without a score can still be found.
  const search = h('input', { class: 'field', type: 'search', id: 'market-search', placeholder: 'Any free agent', value: state.query, on: { input: (e) => { const v = e.target.value; if (v.trim() && state.view !== 'every' && state.view !== 'watch') pickView('every'); change((x) => { state.query = x; })(v); } } });
  const ticks = h('div', { class: 'fo-menu-box', role: 'group', 'aria-label': 'Columns to show' }), box = h('details', { class: 'fo-menu', on: { toggle: () => { if (box.open) drawTicks(); } } }, h('summary', { class: 'mk-chip' }, 'Columns ▾'), ticks);
  /** The columns this list can have, the ones it opens with first. Each list keeps its own choice. */
  function drawTicks(focus = null) {
    const all = catalog(), on = shows(), keys = [...new Set([...usual(), ...EVERY.map((c) => c.key), ...all.keys()])].filter((k) => all.has(k) && k !== 'cppg' && k !== 'xpm' && (REST.includes(k) || usual().includes(k) || EVERY.some((c) => c.key === k) || !Object.hasOwn(FINDS, state.view) || state.positions.size === 1) );
    ticks.replaceChildren(...keys.map((k) => { const c = all.get(k); return h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: on.includes(k), 'data-col': k, on: { change: (e) => { const now_ = shows(); taste.set(columnsKey(), e.target.checked ? [...now_, k].sort((a, b) => (keys.indexOf(a) - keys.indexOf(b))) : now_.filter((x) => x !== k)); refresh(); } } }), c.setLabel ?? c.menuLabel ?? `${c.label}${c.extra ? `, ${c.sub}` : ''}`); }), h('button', { type: 'button', class: 'mk-link', on: { click: () => { taste.set(columnsKey(), null); refresh(); drawTicks('input'); } } }, 'Usual columns'));
    if (focus) ticks.querySelector(focus)?.focus();
  }
  const save = () => { const cols = visible().flatMap((c) => c.csv); saveFile(`ups-market-${state.view}-${snapshot.snapshotDate}.csv`, csvText([['UPS Market', index.season, nameOfView(), count.textContent.trim(), `Recent = ${weeksWord}`], ['Player', 'Position', 'NFL team', 'UPS team', ...cols.map(([t]) => t)], ...list.map((p) => [playerName(p), p.pos, p.team, p.franchiseId ? franchiseById(p.franchiseId)?.name : 'Free agent', ...cols.map(([, f]) => f(p))])])); };
  const filters = h(phone ? 'div' : 'details', { class: phone ? 'mk-more' : 'fo-menu mk-more' }, phone ? null : h('summary', { class: 'mk-chip', id: 'market-filters' }, 'Filters ▾'), h('div', { class: phone ? 'mk-morebox' : 'fo-menu-box', role: 'group', 'aria-label': 'More filters' }, who.box, least.box, weeksBox.box)), heading = h('h3', { class: 'mk-title' }), tag = h('span', { class: 'ulab mk-info', hidden: true, title: 'A proposed list to try. It may change after the commissioner’s review.' }, 'Proposed');
  const nameOfView = () => FREE_AGENT_VIEWS.find(([v]) => v === state.active)?.[1] ?? (state.active === 'watch' ? 'Watchlist' : saved().find((x) => x.id === state.active)?.name) ?? (state.active === undefined ? FREE_AGENT_VIEWS[0][1] : state.everyone ? 'Players, your filters' : 'Free agents, your filters');
  function paint() {
    chips.forEach((b) => b.setAttribute('aria-pressed', String(state.positions.has(b.dataset.value)))); const on = state.view === 'released', extra = [state.everyone, state.least !== 2 && NEED_SCORES.includes(state.view), state.weeks !== 'any'].filter(Boolean).length;
    heading.textContent = nameOfView(); (phone ? filtersBtn : filters.querySelector('summary')).textContent = `Filters${extra ? ` (${extra})` : ''} ▾`;
    who.node.value = state.everyone ? 'all' : 'free'; least.node.value = String(state.least); weeksBox.node.value = state.weeks; for (const n of [box, compareBtn]) n.hidden = on; weeksBox.box.hidden = on; tag.hidden = !PROPOSED.includes(state.active); least.box.hidden = !NEED_SCORES.includes(state.view);
    const here = state.active === undefined ? 'recent' : state.active; side.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === here)));
    const more_ = side.querySelector('.mk-morelists'); if (more_) { const on_ = [...more_.options].some((o) => o.value && o.value === here); more_.value = on_ ? here : ''; more_.dataset.on = String(on_); }
  }
  const tools = h('div', { class: 'mk-chips' }, box, compareBtn, h('button', { type: 'button', class: 'mk-chip', on: { click: save } }, 'Export')); const narrow = globalThis.innerWidth < 1100; if (narrow) filters.lastChild.append(tools);   // one row fewer above the first player
  const strip = h('div', { class: 'mk-filters sx-tools', id: 'market-filter-box', hidden: phone }, h('label', { class: 'mk-find', for: 'market-search' }, h('span', { class: 'sr-only' }, 'Search free agents'), search), h('div', { class: 'mk-chips mk-pos', role: 'group', 'aria-label': 'Positions' }, chips), filters, narrow ? null : h('span', { class: 'sx-gap' }), narrow ? (phone ? keep : null) : tools);
  drawSide(); refresh();
  const key = (cls, word, text) => h('span', null, h('span', { class: `ulab ${cls}` }, word), ` ${text}`);
  return [side, h('div', { class: 'market-results sx-main' }, phone ? strip : null, h('div', { class: 'sx-h' }, heading, tag, picker, count, whyBox),
    phone ? null : strip,
    panel, beside, result, more, note, foot),
    h('div', { class: 'mk-legend' }, key('mk-bid', 'Bid', 'blind-bid window open'), key('mk-add-state', 'Add', 'first-come window open'), key('mk-lock', 'Locked', 'recently released or kicked off'), key('mk-restriction', 'Restricted', 'a verified league rule blocks the team; the reason is named'), key('mk-roster', 'On a UPS roster', 'ownership only'), key('mk-unverified', 'May enter auction', 'not in a pool yet'), key('mk-passes', 'In auction pool', 'nominate in Auctions'), key('mk-unverified', 'Not verified', 'eligibility can’t be established, or the league hasn’t answered'),
      Help(['Bid adds him to one of your bid groups. Nothing is sent until you submit it.', 'Add is open after the Sunday run, until his game kicks off.', 'Locked shows when it ends. It’s the same for every team.', 'Not having a team doesn’t mean he can be added. The league checks every bid and add again.'], 'Action states'))];
}
