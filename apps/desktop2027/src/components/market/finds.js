// The ready-made lists on Market: the question each one answers, who it keeps, the columns it opens with and the order it starts in. A list keeps players by a plain
// rule about facts on record. None of them adds figures together into a score, and none is a recommendation.
import { h } from '../../lib/dom.js';
import { moneyExact, plural } from '../../format/index.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerName } from '../../data/player_index.js';
import { STARTABLE_LEAST } from '../../data/starter_level.js';
import { DIP, againstRoster, aheadOut, dipOf, isOut, partWord } from '../../data/market_finds.js';
import { ordinal } from '../game_day/bits.js';
import { depthPlaces } from '../../live/player_reads.js';
import { formColumns } from '../front_office/performance_view.js';
import { PLAYS, SPLITS } from '../front_office/roster_presets.js';
import { SHOWS } from '../../data/efficiency.js';
import { nextColumns, weekFacts } from '../front_office/matchup_view.js';
import { ageOf, askAges, agesFailed, canAskAges, draftOf } from '../player/ages.js';
import { ask, dataOf } from '../player/facts.js';

export const OFFENSE = Object.freeze(['QB', 'RB', 'WR', 'TE']), FIELD = Object.freeze([...OFFENSE, 'DL', 'LB', 'DB']);
/** Young: this old or younger. Playing: at least this many games this season. */
export const YOUNG = Object.freeze({ age: 24, games: 6 });
/** Approved December 28, 2026: Performance, Efficiency and Low-cost MYM. The other questions are proposals until the commissioner has tried them. */
export const PROPOSED = Object.freeze(['now', 'increase', 'out', 'low', 'young']);
export const QUESTIONS = Object.freeze([['now', 'Help my lineup'], ['increase', 'Growing role'], ['out', 'Next man up'], ['low', 'Buy low'], ['young', 'Young and playing'], ['mym', 'Low-cost MYM']]);
export const LISTS = Object.freeze([['perf', 'Performance'], ['eff', 'Efficiency'], ['recent', 'Highest recent PPG'], ['linebackers', 'Linebackers'], ['kickers', 'Kickers and punters'], ['released', 'Recently released'], ['every', 'Every free agent']]);
/** positions, columns, first order, and phone: the figure beside the name, then the facts under it. about: one line under the title. */
export const FINDS = Object.freeze({
  now: { positions: OFFENSE, cols: ['projected', 'nx', 'mu', 'mine', 'recentPPG', 'stw'], sort: 'projected', figure: 'projected', about: 'Projected by MFL for this week and not listed as out, highest first.' },
  increase: { positions: OFFENSE, cols: ['now', 'change', 'share', 'recentPPG', 'ppg', 'depth'], sort: 'now', figure: 'now', about: 'More of his NFL team’s work in the last four weeks than before them, busiest now first. Snaps aren’t counted here, so a defender’s part is his tackles.' },
  out: { positions: OFFENSE, cols: ['away', 'depth', 'now', 'change', 'recentPPG', 'projected'], sort: 'now', figure: 'now', about: 'A teammate at his position with a bigger part is out, doubtful, suspended or on IR. It says who is missing, not who gets the work.' },
  low: { positions: OFFENSE, cols: ['own', 'pay', 'ppg', 'dip', 'now', 'share', 'nx'], sort: 'ppg', figure: 'ppg', about: `On other UPS teams: a starter by season PPG whose last four games are down at least ${Math.round(100 - 100 * DIP.points)}% while he kept at least ${Math.round(100 * DIP.chances)}% of his chances.` },
  young: { positions: OFFENSE, cols: ['age', 'draft', 'ppg', 'stw', 'now', 'share'], sort: 'ppg', figure: 'ppg', about: `Age ${YOUNG.age} or younger with at least ${YOUNG.games} games this season. Being young and playing is a fact, not a forecast.` },
  mym: { positions: FIELD, cols: ['stw', 'ppg', 'recentPPG', 'now', 'gms', 'age'], sort: 'stw', figure: 'stw', about: `On an NFL team with at least ${STARTABLE_LEAST} games, most startable at his own position first.` },
  perf: { positions: OFFENSE, cols: ['ppg', 'rank', 'recentPPG', 'tr', 'stw', 'gms'], sort: 'ppg', figure: 'ppg', about: `How much, how lately and how steadily, for players with at least ${STARTABLE_LEAST} games.` },
  eff: { positions: OFFENSE, cols: ['now', ...PLAYS, 'ppg', 'stw'], sort: 'now', figure: 'ppg', about: 'What he did with each chance, busiest lately first. Most are small samples, so every rate shows its count and ±.' },
});
const none = (t) => h('span', { class: 'muted' }, t), small = (...x) => h('small', null, ...x), one = (v) => v.toFixed(1), signed = (v) => { const t = Math.abs(v).toFixed(1); return Number(t) === 0 ? '0.0' : `${v > 0 ? '+' : '−'}${t}`; }, two = (...x) => h('span', { class: 'mx-proj' }, ...x);
/**
 * Everything the lists need to know about one player, read once for a drawing of the page. onNews(): a later answer arrived.
 * -> { keep(view, p), columns(pos), waiting(view), tell(view) }
 */
export function findFacts({ snapshot, index, franchiseId, roles, onNews }) {
  const d = { index, snapshot }, row = (p) => ({ id: p.id, pos: p.pos, player: p }); let week = null, away = null, forms = new Map(), chart;
  const next = () => (week ??= nextColumns(weekFacts(d, onNews))), ahead = (p) => (away ??= aheadOut(index, roles))(p), form = (pos) => { if (!forms.has(pos)) forms.set(pos, [formColumns(d, pos, true), formColumns(d, pos, false)]); return forms.get(pos); };
  const depth = () => { const r = ask('nflDepthAll', {}, () => { chart = undefined; onNews(); }); if (chart === undefined && dataOf(r)) chart = depthPlaces(dataOf(r), index.players.map((p) => p.id)); return { state: r.state, by: chart ?? null }; };
  const dips = new Map(), dip = (p) => { if (!dips.has(p.id)) dips.set(p.id, dipOf(p, index, roles)); return dips.get(p.id); }, playing = (p) => !p.franchiseId && p.games >= YOUNG.games;
  const keep = {
    now: (p) => p.projected !== null && !isOut(p), increase: (p) => (roles?.(p).change ?? null) > 0, out: (p) => ahead(p).length > 0, low: (p) => p.franchiseId !== franchiseId && dip(p) !== null,
    young: (p) => playing(p) && typeof ageOf(p.id) === 'number' && ageOf(p.id) <= YOUNG.age, mym: (p) => p.games >= STARTABLE_LEAST && Boolean(p.team) && p.team !== 'FA', perf: (p) => p.games >= STARTABLE_LEAST, eff: (p) => p.games > 0 && Object.hasOwn(SHOWS, p.pos),
  };
  const own = {
    age: { label: 'Age', num: true, value: (p) => { const a = ageOf(p.id); return typeof a === 'number' ? -a : null; }, render: (p) => { const a = ageOf(p.id); return typeof a === 'number' ? String(a) : none(a === null ? 'MFL doesn’t say' : !canAskAges() ? 'Not read here' : agesFailed() ? 'Didn’t load' : '…'); }, csv: [['Age', (p) => ageOf(p.id) ?? null]] },
    draft: { label: 'NFL draft', render: (p) => { const x = draftOf(p.id); return x?.words ? x.words : none(x === undefined ? '…' : 'MFL doesn’t say'); }, csv: [['NFL draft', (p) => draftOf(p.id)?.words ?? null]] },
    change: { label: 'Change', sub: 'last 4 weeks vs. before', num: true, value: (p) => roles?.(p).change ?? null, render: (p) => { const r = roles?.(p); return !r || r.change === null ? none('Too few earlier games') : two(h('b', null, `${signed(r.change)} a game`), small(`from ${one(r.before)}`)); }, csv: [['Change in his part, a game', (p) => { const v = roles?.(p).change ?? null; return v === null ? null : Math.round(v * 10) / 10; }]] },
    away: { label: 'Who is out', sub: 'at his position', render: (p) => { const x = ahead(p); return x.length ? h('span', { class: 'mk-out' }, x.slice(0, 2).map((y) => h('span', null, h('b', null, playerName(y.player)), small(` ${y.status}, ${one(y.part)} ${partWord(p.pos)} a game`))), x.length > 2 ? small(`and ${x.length - 2} more`) : null) : none('Nobody'); }, csv: [['Out ahead of him', (p) => ahead(p).map((y) => `${playerName(y.player)} (${y.status})`).join('; ')]] },
    depth: { label: 'Depth chart', sub: 'ESPN’s', render: (p) => { const { state, by } = depth(), at = by?.get(p.id); return at ? `${ordinal(at.place)} at ${at.slot}` : none(by ? 'Not listed' : state === 'loading' ? '…' : 'Not read here'); }, csv: [['Depth chart, ESPN', (p) => { const at = depth().by?.get(p.id); return at ? `${at.slot} ${at.place}` : null; }]] },
    mine: { label: 'Against this roster', sub: 'by this week’s projection', num: true, value: (p) => { const x = againstRoster(p, index, franchiseId); return x?.of ? x.above / x.of : null; }, render: (p) => { const x = againstRoster(p, index, franchiseId); return !x ? none('No projection') : !x.of ? none(`No ${p.pos} projected`) : `above ${x.above} of ${plural(x.of, p.pos)}`; }, csv: [['Projected above', (p) => { const x = againstRoster(p, index, franchiseId); return x ? `${x.above} of ${x.of}` : null; }]] },
    own: { label: 'UPS team', render: (p) => franchiseById(p.franchiseId)?.name ?? none('Free agent'), csv: [] },
    pay: { label: 'Salary', num: true, value: (p) => p.contract?.currentSalary ?? null, render: (p) => (Number.isFinite(p.contract?.currentSalary) ? two(h('b', null, moneyExact(p.contract.currentSalary)), small(p.contract.remainingYears >= 1 ? `through ${index.season + p.contract.remainingYears - 1}` : 'contract over')) : none('Not recorded')), csv: [['Salary', (p) => p.contract?.currentSalary ?? null]] },
    dip: { label: 'Last 4 games', sub: 'PPG, and before them', num: true, value: (p) => { const x = dip(p); return x ? x.lately / x.before : null; }, render: (p) => { const x = dip(p); return x ? two(h('b', null, one(x.lately)), small(`from ${one(x.before)}`)) : none('Not down'); }, csv: [['Last 4 PPG', (p) => { const x = dip(p); return x ? Math.round(x.lately * 10) / 10 : null; }]] },
  };
  const fromForm = (k, pos) => { const [show, order] = form(pos), c = show[k]; return c && { label: c.label, phoneLabel: c.phoneLabel, menuLabel: c.menuLabel, sub: c.sub, num: c.num, render: (p) => c.render(row(p)), value: c.sortable === false || !order[k].sortValue ? undefined : (p) => order[k].sortValue(row(p)), csv: [[c.menuLabel ?? c.label, (p) => { const v = show[k].sortValue?.(row(p)); return typeof v === 'number' ? Math.round(v * 100) / 100 : null; }]] }; };
  const FORM = ['stw', 'gms', 'tr', 'con', ...SPLITS, 'key'];
  /** pos: the one position on show, or 'all'. */
  function columns(pos) {
    const plays = Object.hasOwn(SHOWS, pos) ? SHOWS[pos] : ['ef'], out = new Map(Object.entries(own)); for (const k of [...FORM, ...plays]) { const c = fromForm(k, pos); if (c) out.set(k, c); }
    for (const k of ['nx', 'mu']) out.set(k, { label: k === 'nx' ? 'Next opponent' : 'Matchup rank', sub: k === 'nx' ? null : 'what they give up to him', render: (p) => next()[k].render(row(p)), csv: [] });
    return out;
  }
  const ages = (list) => { const left = list.filter((p) => ageOf(p.id) === undefined); if (left.length) askAges(left.map((p) => p.id), onNews); return left.length; };
  return { keep: (view, p) => keep[view](p), columns, ages, playing };
}
