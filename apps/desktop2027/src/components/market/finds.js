// The ready-made lists on Market: the question each one answers, who it keeps, the columns it opens with and the order it starts in. A list keeps players by a plain
// rule about facts on record. None of them adds figures together into a score, and none is a recommendation.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { playerName } from '../../data/player_index.js';
import { openWeek } from '../../data/matchups.js';
import { STARTABLE_LEAST } from '../../data/starter_level.js';
import { DEFENSE, RISE, isAway, isOut, nextUp, partWord } from '../../data/market_finds.js';
import { againstTeam, usableWeek, usableWeeks } from '../../data/usable_week.js';
import { ordinal } from '../game_day/bits.js';
import { depthPlaces, depthRows } from '../../live/player_reads.js';
import { formColumns } from '../front_office/performance_view.js';
import { SPLITS } from '../front_office/roster_presets.js';
import { SHOWS } from '../../data/efficiency.js';
import { XFP_CREDIT, XFP_KEYS, expectedBook, XFP_MEANS } from '../../data/expected_points.js';
import { CHANCES, PRODUCTION, STATS, ZONE } from '../../data/football_stats.js';
import { tagLimit } from '../../data/tag_limits.js';
import { Opponent, matchColumns, weekFacts } from '../front_office/matchup_view.js';
import { ageOf, askAges, agesFailed, canAskAges, draftOf } from '../player/ages.js';
import { ask, dataOf } from '../player/facts.js';
import { halfUp, halfUpText } from '../../data/half_up.js';

export const OFFENSE = Object.freeze(['QB', 'RB', 'WR', 'TE']), FIELD = Object.freeze([...OFFENSE, ...DEFENSE]);
/** Positions whose chances are counted the same way, so one rise can be set beside another: carries and targets. */
const TOUCHES = Object.freeze(['RB', 'WR', 'TE']);
/** Young and playing: the age it opens at, the ages an owner can pick, and at least this many games this season. */
export const YOUNG = Object.freeze({ age: 24, from: 21, to: 30, games: 6 });
/** Approved December 28, 2026: Performance, Efficiency and Low-cost MYM. The other questions are proposals until the commissioner has tried them. */
export const PROPOSED = Object.freeze(['now', 'increase', 'out', 'front', 'young']);
export const QUESTIONS = Object.freeze([['now', 'Help my lineup'], ['increase', 'Growing role'], ['out', 'Next man up'], ['front', 'Starting defenders'], ['young', 'Young and playing'], ['mym', 'Low-cost MYM']]);
export const LISTS = Object.freeze([['perf', 'Performance'], ['eff', 'Efficiency'], ['recent', 'Highest recent PPG'], ['linebackers', 'Linebackers'], ['kickers', 'Kickers and punters'], ['released', 'Recently released'], ['every', 'Every free agent']]);
/** positions, columns, first order, and phone: the figure beside the name, then the facts under it. about: one line above the list. why: the rest, behind "About this list". defense: the columns when only defenders are on show. alone: the columns when one position is, where they differ. */
export const FINDS = Object.freeze({
  now: { positions: OFFENSE, cols: ['projected', 'nx', 'mu', 'mine', 'recentPPG', 'stw'], sort: 'projected', figure: 'projected', about: 'Highest MFL projection first' },
  increase: { positions: TOUCHES, cols: ['change', 'share', 'recentPPG', 'ppg', 'stw', 'depth'], defense: ['change', 'hits', 'passes', 'recentPPG', 'stw', 'depth'], sort: 'change', figure: 'change', about: `At least ${RISE.least} more a game in his last four weeks than before them, biggest rise first.` },
  out: { positions: OFFENSE, cols: ['spot', 'away', 'projected', 'nx', 'change', 'recentPPG'], defense: ['spot', 'away', 'projected', 'nx', 'change', 'recentPPG'], sort: 'projected', figure: 'projected', about: 'A teammate ahead of him is out.', why: 'Players ESPN’s depth chart already lists as starters come first. The others are possible, not confirmed: nobody has said who gets the work.' },
  front: { positions: DEFENSE, cols: ['stw', 'recentPPG', 'change', 'hits', 'passes', 'depth'], sort: 'stw', figure: 'stw', about: 'First at his spot on ESPN’s depth chart. No snap counts here.', why: 'Snap counts aren’t in this copy, so the chart stands in for playing time. Tackles, hits and passes defended are results. They don’t say how often he was on the field.' },
  young: { positions: FIELD, cols: ['age', 'exp', 'draft', 'change', 'now', 'ppg', 'stw'], sort: 'ppg', figure: 'ppg', about: `At least ${YOUNG.games} games this season, highest PPG first.`, why: 'Age is a filter here, not a grade: positions age differently.' },
  mym: { positions: FIELD, cols: ['stw', 'ppg', 'recentPPG', 'now', 'gms', 'age'], sort: 'stw', figure: 'stw', about: `At least ${STARTABLE_LEAST} games, most startable at his own position first.` },
  perf: { positions: OFFENSE, cols: ['ppg', 'rank', 'recentPPG', 'tr', 'stw', 't12', 'gms'], sort: 'ppg', figure: 'ppg', about: `Players with at least ${STARTABLE_LEAST} games.` },
  eff: { positions: OFFENSE, cols: ['now', 'ef', ...new Set(OFFENSE.flatMap((p) => CHANCES[p])), 'ppg', 'stw'], alone: ['now', 'ppg', 'xfp', 'ef', ...new Set(OFFENSE.flatMap((p) => CHANCES[p])), 'stw'], sort: 'now', figure: 'ppg', about: `Busiest lately first. Every rate shows its count and ±.${expectedBook() ? ' Pick one position to see expected points (xFP).' : ''}`, ...(expectedBook() ? { why: `${XFP_MEANS.map(([k, t]) => `${k}: ${t}`).join(' ')} ${XFP_CREDIT}` } : {}) },
});
/** The lists that also work for defenders, one tap from the offense. */
export const BOTH_SIDES = Object.freeze({ increase: 'Growing role', out: 'Next man up' });
const none = (t) => h('span', { class: 'muted' }, t), small = (...x) => h('small', null, ...x), one = (v) => halfUpText(v), signed = (v) => { const t = halfUpText(Math.abs(v)); return Number(t) === 0 ? '0.0' : `${v > 0 ? '+' : '−'}${t}`; }, two = (...x) => h('span', { class: 'mx-proj' }, ...x);
/**
 * Everything the lists need to know about one player, read once for a drawing of the page. onNews(): a later answer arrived. when(): { now, run, closes, adds }, how
 * and when a player can be had. start(free, chosen): the page is about to be drawn. free: the free agents on show. chosen: the week the owner picked, or null.
 */
export function findFacts({ snapshot, index, franchiseId, roles, onNews, when = () => ({ now: 0, run: null }), youngAge = () => YOUNG.age }) {
  const d = { index, snapshot }, row = (p) => ({ id: p.id, pos: p.pos, player: p }), open = openWeek(index); let weeks = new Map(), used = new Map(), choices = [], focus = null, up = null, forms = new Map(), chart;
  const at = (w) => { if (!weeks.has(w)) weeks.set(w, weekFacts(d, onNews, w)); return weeks.get(w); }, form = (pos) => { if (!forms.has(pos)) forms.set(pos, [formColumns(d, pos, true), formColumns(d, pos, false)]); return forms.get(pos); };
  const usable = (p) => { if (!used.has(p.id)) used.set(p.id, p.franchiseId ? null : usableWeek(p, { index, games: at(open).games, ...when() })); return used.get(p.id); };
  /** The week the page is about. Every projection, opponent, matchup and comparison is that week's, and none stands in for another's. */
  const here = () => (focus === null ? null : at(focus)), points = (p) => here()?.projected(row(p)) ?? null, known = () => focus !== null && here().projectionsHere(focus), wk = () => (focus === null ? 'his next game' : `Week ${focus}`), gap = () => (open !== null && !at(open).games ? 'Not available' : 'No game left');
  const free = (p) => { const s = here()?.now_(row(p)); return s ? !['over', 'playing'].includes(s.phase) : true; }, against = (p) => againstTeam(p, index, franchiseId, { points: (id) => points(index.byId.get(id)), open: free });
  const depth = () => { const r = ask('nflDepthAll', {}, () => { chart = undefined; up = null; onNews(); }); if (chart === undefined && dataOf(r)) chart = { by: depthPlaces(dataOf(r), index.players.map((p) => p.id)), rows: depthRows(dataOf(r)) }; return { state: r.state, by: chart?.by ?? null, rows: chart?.rows ?? null }; };
  const missing = (p) => (up ??= nextUp(index, roles, depth().rows))(p), playing = (p) => !p.franchiseId && p.games >= YOUNG.games, first = (p) => { const x = depth().by?.get(p.id); return x?.place === 1; };
  const keep = {
    now: (p) => { const u = usable(p); return u !== null && u.week === focus && (focus === open ? !isOut(p) : !isAway(p)) && (points(p) !== null || p.recentGames >= 2); },
    increase: (p) => { const r = roles?.(p); return Boolean(r) && r.change !== null && r.change >= RISE.least && r.nowGames >= RISE.games && !isAway(p); }, out: (p) => missing(p) !== null, front: (p) => DEFENSE.includes(p.pos) && first(p) && !isAway(p) && p.recentGames >= 1,
    young: (p) => playing(p) && typeof ageOf(p.id) === 'number' && ageOf(p.id) <= youngAge(), mym: (p) => p.games >= STARTABLE_LEAST && Boolean(p.team) && p.team !== 'FA' && !tagLimit(p.id, p.contract?.contractStatus, index.season, snapshot), perf: (p) => p.games >= STARTABLE_LEAST, eff: (p) => p.games > 0 && Object.hasOwn(SHOWS, p.pos),
  };
  const asked = (p) => (ageOf(p.id) === null ? 'MFL doesn’t say' : !canAskAges() ? 'Not read here' : agesFailed() ? 'Didn’t load' : '…'), season = (p) => { const y = draftOf(p.id)?.year; return y ? index.season - y + 1 : null; };
  const extra = (key, label, sub) => ({ label, sub, num: true, value: (p) => roles?.(p)[key]?.now ?? null, render: (p) => { const x = roles?.(p)[key]; return !x ? none('Not counted') : two(h('b', null, one(x.now)), x.change === null ? null : small(signed(x.change))); }, csv: [[`${label.replace(' lately', '')}, last 4 weeks`, (p) => { const v = roles?.(p)[key]?.now ?? null; return v === null ? null : halfUp(v); }]] });
  const own = () => ({
    projected: { label: 'Projected', phoneLabel: focusWords('Proj.'), sub: `MFL, ${wk()}`, num: true, value: points, render: (p) => { const v = points(p); return v !== null ? one(v) : none(focus === null ? gap() : known() ? 'None from MFL' : 'Not available'); }, csv: [['Projected by MFL', points]] },
    age: { label: 'Age', num: true, value: (p) => { const a = ageOf(p.id); return typeof a === 'number' ? -a : null; }, render: (p) => { const a = ageOf(p.id); return typeof a === 'number' ? String(a) : none(asked(p)); }, csv: [['Age', (p) => ageOf(p.id) ?? null]] },
    exp: { label: 'NFL season', num: true, value: season, render: (p) => { const n = season(p); return n ? ordinal(n) : none(asked(p)); }, csv: [['NFL season', season]] },
    draft: { label: 'NFL draft', render: (p) => { const x = draftOf(p.id); return x?.words ? x.words : none(x === undefined ? '…' : 'MFL doesn’t say'); }, csv: [['NFL draft', (p) => draftOf(p.id)?.words ?? null]] },
    change: { label: 'Rise in his role', phoneLabel: 'Rise', menuLabel: 'Change in his role', sub: 'last 4 weeks vs. before', num: true, value: (p) => roles?.(p).change ?? null, render: (p) => { const r = roles?.(p); return !r || r.change === null ? none(r?.now == null ? 'Not counted' : 'Too few earlier games') : two(h('b', null, `${signed(r.change)} a game`), small(`${one(r.before)} to ${one(r.now)} ${partWord(p.pos)}`)); }, csv: [['Change in his part, a game', (p) => { const v = roles?.(p).change ?? null; return v === null ? null : halfUp(v); }], ['What is counted', (p) => partWord(p.pos)]] },
    hits: extra('hits', 'QB hits lately', 'last 4 weeks, a game'), passes: extra('passes', 'Passes defended lately', 'last 4 weeks, a game'),
    spot: { label: 'His chance', sub: 'depth chart: ESPN’s', render: (p) => { const x = missing(p), { rows, state } = depth(); if (!x) return none('Nobody ahead is out'); const place = x.place ? `${ordinal(x.place)} at ${x.slot}` : rows ? 'not on the chart' : state === 'loading' ? 'reading the chart' : 'chart not here'; return x.listed ? h('span', { class: 'mk-spot' }, h('b', { class: 'mk-listed' }, 'Listed as starter'), small(place)) : h('span', { class: 'mk-spot' }, h('span', null, 'Possible'), small(place)); }, csv: [['His chance', (p) => { const x = missing(p); return !x ? null : `${x.listed ? 'Listed as starter' : 'Possible'}${x.place ? `, ${ordinal(x.place)} at ${x.slot}` : ''}`; }]] },
    away: { label: 'Who is out', sub: 'and his chances a game', render: (p) => { const x = missing(p)?.missing ?? []; return x.length ? h('span', { class: 'mk-out' }, x.slice(0, 2).map((y) => h('span', null, h('b', null, playerName(y.player)), small(` ${y.status}, ${one(y.part)} ${partWord(y.player.pos)}`))), x.length > 2 ? small(`and ${x.length - 2} more`) : null) : none('Nobody'); }, csv: [['Out ahead of him', (p) => (missing(p)?.missing ?? []).map((y) => `${playerName(y.player)} (${y.status})`).join('; ')]] },
    depth: { label: 'Depth chart', sub: 'ESPN’s', render: (p) => { const { state, by } = depth(), x = by?.get(p.id); return x ? `${ordinal(x.place)} at ${x.slot}` : none(by ? 'Not listed' : state === 'loading' ? '…' : 'Not read here'); }, csv: [['Depth chart, ESPN', (p) => { const x = depth().by?.get(p.id); return x ? `${x.slot} ${x.place}` : null; }]] },
    mine: { label: 'Against this roster', phoneLabel: 'This roster', sub: `by projection, ${wk()}`, num: true, value: (p) => { const x = against(p); return x?.of ? x.above / x.of : null; }, render: (p) => { const x = against(p); return !x ? none(known() ? 'No projection' : 'Not available') : !x.of ? none(`No ${p.pos} projected`) : two(h('span', null, 'above ', h('b', null, String(x.above)), ` of ${plural(x.of, p.pos)}`), x.best ? small(`${one(x.best.by)} more than ${playerName(x.best.player)}`) : null); }, csv: [['Projected above', (p) => { const x = against(p); return x ? `${x.above} of ${x.of}` : null; }]] },
  });
  function focusWords(word) { return `${word}${focus === null ? '' : `, Wk ${focus}`}`; }
  /** An amount rather than a rate or a share: here it is always a game's worth, and says so. */
  const perGame = (k) => Boolean(STATS[k]?.amount) || (Object.hasOwn(ZONE, k) && k !== 'rzshare');
  const fromForm = (k, pos) => { const [show, order] = form(pos), c = show[k]; return c && { label: c.label, phoneLabel: c.phoneLabel, menuLabel: c.menuLabel, set: c.set, setLabel: c.setLabel, sub: perGame(k) ? (c.sub ? `${c.sub}, a game` : 'a game') : c.sub, num: c.num, lowFirst: c.lowFirst, ties: c.ties && ((a, b) => c.ties(row(a), row(b))), render: (p) => c.render(row(p)), value: c.sortable === false || !order[k].sortValue ? undefined : (p) => order[k].sortValue(row(p)), csv: c.set ? c.csv.map(([name, read]) => [name, (p) => read(row(p))]) : [[`${c.menuLabel ?? c.label}${perGame(k) ? ', a game' : ''}`, (p) => { const v = show[k].sortValue?.(row(p)); return typeof v === 'number' ? halfUp(v, 2) : null; }]] }; };
  const FORM = ['stw', 'gms', 'avl', 'tr', 'con', ...SPLITS, ...(expectedBook() ? XFP_KEYS : [])];
  /** pos: the one position on show, or 'all'. */
  function columns(pos) {
    const plays = Object.hasOwn(PRODUCTION, pos) ? [...new Set([...(pos === 'QB' ? ['t12'] : []), ...(CHANCES[pos] ?? []), ...PRODUCTION[pos]])] : ['ef', 'main'], out = new Map(Object.entries(own())); for (const k of [...FORM, ...plays]) { const c = fromForm(k, pos); if (c) out.set(k, c); }
    const week = here() && matchColumns(here(), { isOpen: () => false, openRow() {} });
    out.set('nx', { label: 'Opponent', sub: wk(), render: (p) => (week ? Opponent(here(), row(p)) : none(gap())), csv: [] });
    out.set('mu', { label: 'Matchup', menuLabel: 'Matchup rank', sub: 'points allowed', num: false, value: (p) => (week ? week.mu.sortValue(row(p)) : null), render: (p) => (week ? week.mu.render(row(p)) : none(gap())), csv: [] });
    return out;
  }
  const ages = (list) => { const left = list.filter((p) => ageOf(p.id) === undefined); if (left.length) askAges(left.map((p) => p.id), onNews); return left.length; };
  /** Everything is worked out again: an answer may have arrived since the last drawing. */
  function start(list, chosen = null) { weeks = new Map(); used = new Map(); up = null; choices = open === null ? [] : usableWeeks(list.map(usable)); focus = choices.find((x) => x.week === chosen)?.week ?? choices[0]?.week ?? null; }
  /** What the page says about its week: { week, choices, games, projections: 'here' | 'loading' | 'none', readAt, sure }. */
  const aboutWeek = () => ({ week: focus, choices, games: open === null ? 'over' : at(open).games ? 'here' : at(open).reads.games?.state === 'loading' ? 'loading' : 'none', projections: known() ? 'here' : focus !== null && here().reads.projections(focus)?.state === 'loading' ? 'loading' : 'none', readAt: known() ? here().projectionsAt(focus) : null, sure: [...used.values()].every((u) => !u || u.week !== focus || u.sure),
    // games left in the week being played, which only a first-come add could reach
    sooner: open !== null && focus !== null && focus > open && Object.values(at(open).games?.byTeam ?? {}).some((l) => l.some((g) => g.week === open && !g.final && g.kickoff && g.kickoff > when().now)) });
  return { keep: (view, p) => keep[view](p), columns, ages, playing, start, aboutWeek, listed: (p) => missing(p)?.listed === true, chart: () => depth().state };
}
