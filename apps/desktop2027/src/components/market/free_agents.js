// Free agents, as approved: who can be had, how often he has been used lately, and one button that bids, adds or says why not. Presets are filters an owner
// chooses, never advice. A bid or an add starts through startAction (kit/act.js); nothing here can send.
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
import { usageOf, recentWeeks, nextBidRun, firstRunFor, lockedAfterDrop, pickupPay, EARLIER_GAMES } from '../../data/market_facts.js';
import { newId } from '../../data/plans.js';
import { POSITIONS, dateLabel, timeLabel, etParts, moneyExact } from '../../format/index.js';
import { csvText } from '../../screens/statistics.js';
import { saveFile } from '../draft/bits.js';
import { openPlayerProfile } from '../player/profile.js';
import { weeksText } from '../standings/as_of.js';
import { StarButton, points, projectedCell, projectedNote, freeAgentScores, watchlist, comparison, COMPARE_LIMIT, InjuryTag } from '../player/parts.js';
import { actionNote } from '../kit/act.js';
import { AcquireButton, addsLine, watchAdds, ADD_SALARY } from './add.js';
import { Help, Who } from './bits.js';

const SIZE = 50, DAY = 86400, OFFENSE = ['QB', 'RB', 'WR', 'TE'];
export const RELEASE_DAYS = 14;
export const FREE_AGENT_VIEWS = Object.freeze([['recent', 'Highest recent points per game'], ['increase', 'Largest opportunity increase'], ['linebackers', 'Linebackers, last 4 weeks'], ['kickers', 'Kickers and punters'], ['released', 'Recently released'], ['every', 'Every free agent']]);
/** The positions a view starts with. An owner can switch any of them on or off. */
const STARTS = { recent: OFFENSE, increase: OFFENSE, linebackers: ['LB'], kickers: ['PK', 'PN'] }, NEED_SCORES = ['recent', 'increase', 'linebackers', 'kickers'];
const none = (text) => h('span', { class: 'muted' }, text);
/** Free agents a UPS team let go in the last two weeks of the move log, newest first. */
export function recentReleases(index, transactions) {
  const last = transactions?.rows[0]?.at; if (!last) return [];
  return index.players.filter((p) => !p.franchiseId).map((p) => ({ player: p, move: release(p) })).filter((x) => x.move && x.move.at >= last - RELEASE_DAYS * DAY).sort((a, b) => b.move.at - a.move.at || a.player.id.localeCompare(b.player.id));
}
const byName = (a, b) => (a.name ?? '￿').localeCompare(b.name ?? '￿') || a.id.localeCompare(b.id, 'en', { numeric: true });
/** Highest first. Nobody without a figure is ever ahead of someone with one. Level players go by regular-season points per game, then by name. */
const highFirst = (value) => (a, b) => { const x = value(a), y = value(b); return x === y ? (b.ppg ?? -Infinity) - (a.ppg ?? -Infinity) || byName(a, b) : x === null ? 1 : y === null ? -1 : y - x; };
/** The players in one view. The first four need scores in the last four weeks (`least` of them); the rest show everyone who fits. sort: a figure's name, or a function that reads it. */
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
  const index = playerIndex(snapshot), watch = watchlist(franchiseId), releases = recentReleases(index, snapshot.transactions), releaseOf = new Map(releases.map((x) => [x.player.id, x.move])), usage = usageOf(statisticsBook(), index), used = usage ? new Map(index.players.map((p) => [p.id, usage(p)])) : null;
  const compare = comparison(franchiseId), mine = ownThings(store), taste = personal(store), viewsKey = `market.views.${franchiseId}`, now = nowOr(Date.parse(`${snapshot.snapshotDate}T16:00:00Z`)) / 1000, seasonEnd = snapshot.calendar?.rows.find((r) => r.season === index.season && r.key === 'finals')?.start ?? null, lastDay = seasonEnd ? Date.parse(seasonEnd) / 1000 + 5 * DAY : Infinity;
  const { run } = nextBidRun(snapshot, now), over = run === null, week = index.projections, weeks = recentWeeks(index.through), weeksWord = weeksText(...weeks), figure = (p, k) => used?.get(p.id)[k] ?? null;
  const SORTS = [['recentPPG', 'Recent PPG'], ['ppg', 'Season PPG'], ...(usage ? [['now', 'Opportunities per game', (p) => figure(p, 'now')], ['change', 'Opportunity change', (p) => figure(p, 'change')], ['share', 'Target share', (p) => figure(p, 'share')]] : []), ...(week ? [['projected', `Projected, Week ${week.week}`]] : []), ['games', 'Season games'], ['points', 'Season points'], ['name', 'Name']];
  const state = { view: 'recent', positions: new Set(OFFENSE), query: '', sort: 'recentPPG', least: 2, everyone: false, comparing: compare.size > 0 };
  let shown = SIZE, adds = null, buttons = [], list = [];
  const result = h('div', { class: 'fo-results' }), count = h('p', { role: 'status', class: 'mk-count', tabindex: '-1' }), more = h('div', { class: 'player-more' }), foot = h('div', { class: 'mk-foot' }), beside = h('div', { class: 'mk-beside' }), compareBtn = h('button', { type: 'button', class: 'mk-chip', on: { click: () => { state.comparing = !state.comparing; refresh(); } } });
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => { result.querySelectorAll('[data-star]').forEach((b) => { const on = watch.has(b.dataset.star); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', String(on)); }); } });

  // ---------- the one button ----------
  const note = h('p', { class: 'mk-dim', id: 'market-bid-note' }), say = () => { note.textContent = [actionNote(franchiseId), addsLine(adds)].filter(Boolean).join(' '); }; say();
  watchAdds((r) => { adds = r; buttons.forEach((b) => b.set(r)); say(); });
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
  const pct = (v) => `${Math.round(v * 100)}%`, one = (v) => (v === null ? null : Math.round(v * 10) / 10);
  const opps = (p) => { if (!usage) return away(); const { now: n, change } = used.get(p.id); if (n === null) return dash('Not counted'); const by = one(change); return h('span', { class: 'market-period' }, n.toFixed(1), by === null ? null : [' ', h('span', { class: by > 0 ? 'mk-up' : by < 0 ? 'mk-down' : 'muted' }, `${by > 0 ? '+' : by < 0 ? '−' : ''}${Math.abs(by).toFixed(1)}`)]); };
  const short = (a, b) => (b < a ? 'none yet' : a === b ? `Wk ${a}` : `Wk ${a}–${b}`);   // the season's figures stop with the regular season and the recent ones run on into the playoffs
  const EVERY = [
    { key: 'recentPPG', label: 'Recent', sub: `${short(...weeks)} · games · PPG`, num: true, render: (p) => pair(p.recentGames, p.recentPPG), csv: [['Recent games', (p) => p.recentGames], ['Recent PPG', (p) => one(p.recentPPG)]] },
    { key: 'ppg', label: 'Season', sub: `${short(1, index.regularThrough)} · games · PPG`, num: true, render: (p) => pair(p.games, p.ppg), csv: [['Season games', (p) => p.games], ['Season PPG', (p) => one(p.ppg)]] },
    { key: 'rank', label: 'Rank', sub: 'season, position', num: true, fit: 2, render: (p) => (p.pointsRank ? p.pos + p.pointsRank.rank : none('no rank')), csv: [['Season rank at position', (p) => p.pointsRank?.rank ?? null]] },
    { key: 'now', label: 'Opportunities/G', sub: 'recent · change', num: true, fit: 1, render: opps, csv: [['Opportunities per game, recent', (p) => one(figure(p, 'now'))], ['Change', (p) => one(figure(p, 'change'))]] },
    { key: 'share', label: 'Target share', sub: 'recent', num: true, fit: 1, render: (p) => { if (!usage) return away(); const v = figure(p, 'share'); return v === null ? dash('Not counted') : pct(v); }, csv: [['Target share, recent', (p) => { const v = figure(p, 'share'); return v === null ? null : pct(v); }]] },
    ...(week ? [{ key: 'projected', extra: true, label: 'Projected', sub: `Week ${week.week}`, num: true, fit: 3, render: (p) => projectedCell(p.projected), csv: [[`Projected, Week ${week.week}`, (p) => p.projected]] }] : []),
    { key: 'points', extra: true, label: 'Points', sub: 'season', num: true, fit: 3, render: (p) => (p.points === null ? none('None') : points(p.points)), csv: [['Season points', (p) => p.points]] }];
  const chosen = () => { const v = taste.get('market.columns', null); return Array.isArray(v) ? new Set(v) : new Set(EVERY.filter((c) => !c.extra).map((c) => c.key)); }, visible = () => { const on = chosen(); return EVERY.filter((c) => on.has(c.key)); };
  const name = { key: 'name', label: 'Player', id0: true, render: (p) => Who(p, open) }, star = { key: 'watch', label: h('span', { role: 'img', 'aria-label': 'Watchlist' }, '☆'), render: (p) => StarButton(p, watch, () => { if (state.view === 'watch') { refresh(); count.focus(); } }) };
  const tick = { key: 'pick', label: h('span', { class: 'sr-only' }, 'Compare'), render: (p) => h('input', { type: 'checkbox', class: 'mk-pick', checked: compare.has(p.id), disabled: !compare.has(p.id) && compare.full, 'aria-label': `Compare ${playerName(p)}`, on: { change: (e) => { if (e.target.checked) compare.add(p.id); else compare.remove(p.id); refresh(); result.querySelector(`[aria-label="${CSS.escape(`Compare ${playerName(p)}`)}"]`)?.focus(); } } }) };
  const action = { key: 'action', label: ownOr(franchiseId, 'Action for your team', 'Action'), sub: 'the league’s answer', render: act };
  const gone = (p) => releaseOf.get(p.id), was = (p) => { const pay = pickupPay(p); return pay ? h('span', { class: 'mk-was' }, `${moneyExact(pay.amount ?? ADD_SALARY)} when added`, h('span', null, 'terms ', h('span', { class: 'mk-nv' }, 'Not verified'))) : h('span', { class: 'mk-nv' }, 'Not verified'); };
  const window = (p) => { const first = firstRunFor(gone(p).at); return first > lastDay ? none('After the season') : first <= now ? `Since ${runDay(first)}` : runDay(first); };
  const releasedColumns = [{ ...name, render: (p) => Who(p, open, false) }, { key: 'pos', label: 'Position', render: (p) => p.pos }, { key: 'from', label: 'Released by', render: (p) => h('span', { class: 'mk-from' }, franchiseById(gone(p).franchiseId)?.name, gone(p).franchiseId === franchiseId ? h('small', { class: 'mk-dim' }, 'you') : null) }, { key: 'when', label: 'Release time', render: (p) => (gone(p).kind === 'blindBid' ? runDay(gone(p).at) : `${dateLabel(gone(p).at * 1000)}, ${timeLabel(gone(p).at * 1000)}`) },
    { key: 'was', label: 'Previous contract', fit: 2, render: was }, { key: 'action', label: 'Acquisition eligibility', sub: ownOr(franchiseId, 'for your team', 'the league’s answer'), render: act }, { key: 'window', label: 'Next eligible window', fit: 3, render: window }, { key: 'stats', label: 'Available stats', sub: 'season games · PPG', num: true, fit: 1, render: (p) => pair(p.games, p.ppg) }];
  // On a phone the button comes right after the name, so nobody has to scroll sideways to bid.
  /** Where each fact goes when a phone lists the players one under another. */
  const PHONE = { pick: 'lead', watch: 'lead', name: 'name', recentPPG: 'figure', ppg: 'figure', stats: 'figure', action: 'under', rank: 'under', when: 'under' };
  const phone = globalThis.innerWidth < 600, columns = () => { const lead = [state.comparing ? tick : null, star, name].filter(Boolean), rest = visible(); return state.view === 'released' ? (phone ? [releasedColumns[0], releasedColumns[5], ...releasedColumns.filter((_, i) => i && i !== 5)] : releasedColumns) : phone ? [...lead.filter((c) => c === tick), name, action, star, ...rest] : [...lead, ...rest, action]; };

  // ---------- the list ----------
  const orderBy = () => SORTS.find(([k]) => k === state.sort)?.[2] ?? state.sort, group = () => (state.everyone ? 'players' : 'available players'), whole = () => state.positions.size === POSITIONS.length;
  const kindWords = () => { const on = [...state.positions]; return on.length === OFFENSE.length && OFFENSE.every((p) => on.includes(p)) ? group().replace('players', 'offensive players') : whole() ? group() : `${group()} at ${POSITIONS.filter((p) => on.includes(p)).join(', ') || 'no position'}`; };
  function refresh() {
    buttons = []; const at = whole() ? null : [...state.positions], options = { positions: at, query: state.query, watched: watch.ids(), releases, sort: orderBy(), least: state.least, everyone: state.everyone };
    list = freeAgentView(index, state.view, options); if (state.view === 'increase' && usage) list = list.filter((p) => figure(p, 'change') !== null);
    // Listed by position, the same for every owner; inside a position the latest release comes first.
    if (state.view === 'released') list.sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || gone(b).at - gone(a).at || byName(a, b));
    const rows = list.slice(0, shown), pool = index.players.filter((p) => (state.everyone || !p.franchiseId) && (!at || at.includes(p.pos))).length, n = (v) => v.toLocaleString('en-US'), first = list.length > rows.length ? ` First ${rows.length} shown.` : '';
    count.replaceChildren(...(state.view === 'released' ? [h('b', null, `${n(list.length)} ${list.length === 1 ? 'player' : 'players'}`), ` released by a UPS team in the last ${RELEASE_DAYS} days. Facts only, the same for every owner, listed by position.${first} `]
      : [h('b', null, `${n(list.length)} of ${n(pool)}`), ` ${kindWords()}${state.view === 'watch' ? ' on your watchlist' : NEED_SCORES.includes(state.view) ? ` with an MFL score in ${state.least === 4 ? 'all' : state.least === 1 ? 'any' : `${state.least}+`} of the last four NFL weeks` : ''}.${first}`]));
    result.replaceChildren(rows.length ? DataTable({ caption: 'Free agent list', tableClass: `market-ledger${state.view === 'released' ? ' mk-released' : ''}`, columns: columns().map((c) => ({ ...c, phone: PHONE[c.key] })), rows, mineKey: (p) => state.comparing && compare.has(p.id) }) : h('p', { class: 'muted market-empty' }, state.view === 'watch' && !state.query ? 'No players saved yet. Use the star next to a player to keep him here.' : state.view === 'increase' && !usage ? 'Usage isn’t available here.' : 'No players match. Turn on more positions, or try “Every free agent” to search the whole list.'));
    more.replaceChildren(...(list.length > rows.length ? [Button({ label: `Show ${Math.min(SIZE, list.length - rows.length)} more`, onClick: () => { const from = shown; shown += SIZE; refresh(); result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus(); } })] : []));
    foot.replaceChildren(...(state.view === 'released' ? [h('span', { class: 'mk-dim' }, 'Locked until the first run more than 24 hours after the release (league rule).'), Help(['It shows players a UPS team let go in the last two weeks who are still free. The list isn’t a ranking.', 'Previous contract is what the team that let him go paid when it picked him up this season. A player it already had, or traded for, reads Not verified.', 'A player whose game has kicked off waits for the next Thursday run, whatever this list says.', 'First-come adds never lift the lock. Only a blind-bid run does.'], 'About this filter')]
      : [h('span', { class: 'mk-dim' }, `Opportunities/G = carries plus targets per game. Recent = NFL ${weeksWord[0].toLowerCase()}${weeksWord.slice(1)}.`), Help([`Every figure is from the ${index.season} season. Season is ${weeksText(1, index.regularThrough)}, the regular season.${weeks[1] > index.regularThrough ? ' Recent includes playoff weeks, so it can count more games.' : ''} ${freeAgentScores(index) ?? 'Games and ranks count only weeks a player was on a UPS active roster, so most free agents have none.'} A missing score is not a zero.`,
        usage ? `Opportunities are throws and carries for a quarterback, kicks tried for a kicker and punts for a punter. The change compares with ${usage.from > 1 ? weeksText(1, usage.from - 1) : 'earlier weeks'} and is blank with fewer than ${EARLIER_GAMES} earlier games.` : 'Opportunities and target share aren’t available here.', usage && (usage.from !== weeks[0] || usage.to !== weeks[1]) ? `The box scores here cover ${weeksText(usage.from, usage.to)}.` : null,
        'Target share is his part of his NFL team’s targets in the games he played.', 'Snap counts aren’t available.', 'The views are filters you choose, not recommendations.', week ? projectedNote(index) : null], 'About these columns')]).filter(Boolean));
    compareBtn.textContent = compare.size ? `Compare (${compare.size})` : 'Compare'; compareBtn.setAttribute('aria-pressed', String(state.comparing)); beside.replaceChildren(...(state.comparing ? Compare() : [])); paint();
  }
  /** The picked players side by side: facts, no winner. */
  function Compare() {
    const picked = compare.ids().map((id) => index.byId.get(id)).filter(Boolean); if (!picked.length) return [h('p', { class: 'mk-dim' }, `Tick up to ${COMPARE_LIMIT} players to compare them here.`)];
    const cells = [['Position · NFL team', (p) => [p.pos, p.team ?? 'No NFL team'].filter(Boolean).join(' · ')], ['Injury', (p) => (p.injury ? InjuryTag(p) : 'None listed')], ['Season games · PPG', (p) => pair(p.games, p.ppg)], ['Rank, season, position', (p) => EVERY[2].render(p)], [`Recent games · PPG (${weeksWord})`, (p) => pair(p.recentGames, p.recentPPG)], ['Opportunities/G, recent · change', opps], ['Offensive snaps, recent', away], ['Target share, recent', (p) => EVERY[5].render(p)], ['Action for your team', act]];
    return [h('div', { class: 'mk-h-row' }, h('h3', { class: 'mk-h' }, `Compare · ${picked.length} ${picked.length === 1 ? 'player' : 'players'} `, h('span', { class: 'mk-h-m' }, 'facts side by side, no winner picked')), h('a', { class: 'mk-link', href: '#/players/compare' }, 'Open in Players'), h('button', { type: 'button', class: 'mk-link', on: { click: () => { compare.clear(); refresh(); compareBtn.focus(); } } }, 'Clear')),
      DataTable({ caption: 'Compared players', tableClass: 'dt-text mk-cmp', rows: cells.map(([label, f]) => ({ label, f })), columns: [{ key: 'label', label: h('span', { class: 'sr-only' }, 'Measure'), id0: true }, ...picked.map((p) => ({ key: `p${p.id}`, label: playerName(p), render: (r) => r.f(p) }))] })];
  }

  // ---------- views and filters ----------
  const change = (fn) => (v) => { fn(v); shown = SIZE; refresh(); };
  const saved = () => { const v = mine.get(viewsKey, []); return Array.isArray(v) ? v.filter((x) => typeof x?.id === 'string' && typeof x.name === 'string' && Array.isArray(x.positions) && [...FREE_AGENT_VIEWS.map(([k]) => k), 'watch'].includes(x.view)) : []; };
  const pickView = change((v) => { state.view = v; state.positions = new Set(STARTS[v] ?? POSITIONS); state.sort = v === 'increase' && usage ? 'change' : 'recentPPG'; state.active = v; });
  const useSaved = change((x) => { Object.assign(state, { view: x.view, positions: new Set(x.positions.filter((p) => POSITIONS.includes(p))), sort: SORTS.some(([k]) => k === x.sort) ? x.sort : 'recentPPG', least: [1, 2, 3, 4].includes(x.least) ? x.least : 2, everyone: x.everyone === true, active: x.id }); });
  const side = h('aside', { class: 'market-side mk-views', 'aria-label': 'Saved views' }), item = (key, label, go) => h('button', { type: 'button', class: 'market-preset', dataset: { view: key }, 'aria-pressed': 'false', on: { click: go } }, label);
  function drawSide(focus) {
    side.replaceChildren(h('h3', { title: 'Presets are filters you choose, not recommendations.' }, 'Views'), ...FREE_AGENT_VIEWS.map(([v, label]) => item(v, label + (v === 'released' ? ` (${releases.length})` : ''), () => pickView(v))), item('watch', 'Watchlist', () => pickView('watch')),
      ...saved().map((x) => h('div', { class: 'mk-view' }, item(x.id, x.name, () => useSaved(x)), h('button', { type: 'button', class: 'mk-x', 'aria-label': `Remove the view ${x.name}`, on: { click: () => { mine.set(viewsKey, saved().filter((y) => y.id !== x.id)); drawSide('[data-save]'); paint(); } } }, '×'))),
      h('button', { type: 'button', class: 'mk-link', dataset: { save: '1' }, on: { click: (e) => keepView(e.currentTarget) } }, '+ Save this view'));
    if (focus) side.querySelector(focus)?.focus();
  }
  function keepView(opener) {
    const field = h('input', { class: 'field', id: 'market-view-name', maxlength: 40 }), wrong = h('p', { class: 'bid-error', role: 'alert' });
    const box = openDialog({ title: 'Save this view', returnFocus: opener, initial: '#market-view-name', body: h('div', { class: 'bid-sheet' }, h('label', { class: 'fo-field', for: 'market-view-name' }, 'Name', field), h('p', { class: 'muted' }, 'It keeps these filters and this order in this browser. Only you see it.'), wrong),
      actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Save view', variant: 'pri', keepOpen: true, onClick: () => { const label = field.value.trim(); if (!label) { wrong.textContent = 'Give the view a name.'; return field.focus(); } const x = { id: newId(), name: label, view: state.view, positions: [...state.positions], sort: state.sort, least: state.least, everyone: state.everyone }; const kept = mine.set(viewsKey, [...saved(), x].slice(-12)); if (!kept) { wrong.textContent = 'This browser won’t keep it.'; return null; } state.active = x.id; box.close('go'); drawSide(`[data-view="${x.id}"]`); return paint(); } }] });
  }
  const chips = POSITIONS.map((p) => h('button', { type: 'button', class: 'mk-chip', dataset: { value: p }, on: { click: () => change(() => { if (!state.positions.delete(p)) state.positions.add(p); state.active = null; })() } }, p));
  const select = (id, label, options, go) => { const node = h('select', { id, on: { change: (e) => go(e.target.value) } }, options.map(([v, t]) => h('option', { value: v }, t))); return { node, box: h('label', { class: 'mk-chip mk-chip-menu', for: id }, h('span', { class: 'mk-chip-k' }, label), node) }; };
  const who = select('market-who', 'Players', [['free', 'Available to you'], ['all', 'Every player']], change((v) => { state.everyone = v === 'all'; state.active = null; })), least = select('market-recent', 'Recent', [2, 3, 4, 1].map((n) => [n, `${weeksWord[0].toLowerCase()}${weeksWord.slice(1)} · ${n === 4 ? 'all 4' : `${n}+`} ${n === 1 ? 'game' : 'games'}`]), change((v) => { state.least = Number(v); state.active = null; }));
  const order = h('details', { class: 'fo-menu' }, h('summary', { class: 'mk-chip', id: 'market-sort' }, 'Sort ▾'), h('div', { class: 'fo-menu-box', role: 'radiogroup', 'aria-label': 'Sort by' }, SORTS.map(([k, label]) => h('label', { class: 'fo-tick' }, h('input', { type: 'radio', name: 'market-sort', value: k, on: { change: () => { change(() => { state.sort = k; state.active = null; })(); order.open = false; order.querySelector('summary').focus(); } } }), label))));
  // Typing a name searches the whole free-agent list, whichever view is open, so a player without a score can still be found.
  const search = h('input', { class: 'field', type: 'search', id: 'market-search', placeholder: 'Any free agent', on: { input: (e) => { const v = e.target.value; if (v.trim() && state.view !== 'every' && state.view !== 'watch') pickView('every'); change((x) => { state.query = x; })(v); } } });
  const box = h('details', { class: 'fo-menu' }, h('summary', { class: 'mk-chip' }, 'Columns ▾'), h('div', { class: 'fo-menu-box', role: 'group', 'aria-label': 'Columns to show' }, EVERY.map((c) => h('label', { class: 'fo-tick' }, h('input', { type: 'checkbox', checked: chosen().has(c.key), on: { change: (e) => { const on = chosen(); if (e.target.checked) on.add(c.key); else on.delete(c.key); taste.set('market.columns', [...on]); refresh(); } } }), `${c.label}${c.extra ? `, ${c.sub}` : ''}`))));
  const save = () => { const cols = visible().flatMap((c) => c.csv); saveFile(`ups-market-${state.view}-${snapshot.snapshotDate}.csv`, csvText([['UPS Market', index.season, count.textContent.trim(), `Recent = ${weeksWord}`], ['Player', 'Position', 'NFL team', 'UPS team', ...cols.map(([t]) => t)], ...list.map((p) => [playerName(p), p.pos, p.team, p.franchiseId ? franchiseById(p.franchiseId)?.name : 'Free agent', ...cols.map(([, f]) => f(p))])])); };
  const filters = h('details', { class: 'fo-menu mk-more' }, h('summary', { class: 'mk-chip', id: 'market-filters' }, 'Filters ▾'), h('div', { class: 'fo-menu-box', role: 'group', 'aria-label': 'More filters' }, who.box, least.box)), heading = h('h3', { class: 'mk-title' });
  const nameOfView = () => FREE_AGENT_VIEWS.find(([v]) => v === state.active)?.[1] ?? (state.active === 'watch' ? 'Watchlist' : saved().find((x) => x.id === state.active)?.name) ?? (state.active === undefined ? FREE_AGENT_VIEWS[0][1] : state.everyone ? 'Players, your filters' : 'Free agents, your filters');
  function paint() {
    chips.forEach((b) => b.setAttribute('aria-pressed', String(state.positions.has(b.dataset.value)))); const on = state.view === 'released', extra = [state.everyone, state.least !== 2 && NEED_SCORES.includes(state.view)].filter(Boolean).length;
    heading.textContent = nameOfView(); filters.querySelector('summary').textContent = `Filters${extra ? ` (${extra})` : ''} ▾`;
    who.node.value = state.everyone ? 'all' : 'free'; least.node.value = String(state.least); order.querySelectorAll('input').forEach((x) => { x.checked = x.value === state.sort; }); for (const n of [order, box, compareBtn]) n.hidden = on; least.box.hidden = !NEED_SCORES.includes(state.view);
    side.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === (state.active === undefined ? 'recent' : state.active))));
  }
  drawSide(); refresh();
  const key = (cls, word, text) => h('span', null, h('span', { class: `ulab ${cls}` }, word), ` ${text}`);
  return [side, h('div', { class: 'market-results sx-main' }, h('div', { class: 'sx-h' }, heading, count),
    h('div', { class: 'mk-filters sx-tools' }, h('label', { class: 'mk-find', for: 'market-search' }, h('span', { class: 'sr-only' }, 'Search free agents'), search), h('div', { class: 'mk-chips mk-pos', role: 'group', 'aria-label': 'Positions' }, chips), filters, h('span', { class: 'sx-gap' }), h('div', { class: 'mk-chips' }, order, box, compareBtn, h('button', { type: 'button', class: 'mk-chip', on: { click: save } }, 'Export'))),
    note, beside, result, more, foot),
    h('div', { class: 'mk-legend' }, key('mk-bid', 'Bid', 'blind-bid window open'), key('mk-add-state', 'Add', 'first-come window open'), key('mk-lock', 'Locked', 'recently released or kicked off'), key('mk-restriction', 'Restricted', 'a verified league rule blocks the team; the reason is named'), key('mk-roster', 'On a UPS roster', 'ownership only'), key('mk-unverified', 'May enter auction', 'not in a pool yet'), key('mk-passes', 'In auction pool', 'nominate in Auctions'), key('mk-unverified', 'Not verified', 'eligibility can’t be established, or the league hasn’t answered'),
      Help(['Bid adds him to one of your bid groups. Nothing is sent until you submit it.', 'Add is open after the Sunday run, until his game kicks off.', 'Locked shows when it ends. It’s the same for every team.', 'Not having a team doesn’t mean he can be added. The league checks every bid and add again.'], 'Action states'))];
}
