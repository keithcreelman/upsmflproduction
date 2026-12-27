// How a player has scored: how much, lately, how steadily, and doing what. The columns of the roster's Performance view. Everything here is already on record: UPS
// scores by week, and NFL box scores saved with this version. There is no forecast, no expected points and no rating made up for the page.
import { h } from '../../lib/dom.js';
import { recentForm } from '../../data/player_stats.js';
import { boxTotals, statisticsBook } from '../../data/statistics_model.js';
import { weeksText } from '../standings/as_of.js';
import { none } from './parts.js';
import { small } from './desk.js';

const n = (o, k) => (typeof o?.[k] === 'number' ? o[k] : null), one = (v) => v.toFixed(1).replace('-', '−');
const each = (k, d = 1) => [(b) => { const v = [].concat(k).map((x) => n(b.totals, x)); return v.includes(null) ? null : v.reduce((a, x) => a + x, 0) / b.games; }, d], share = (a, b) => [(x) => { const up = n(x.totals, a), all = n(x.totals, b); return up === null || !all ? null : (100 * up) / all; }, 0, '%'], mean = (a, b) => [(x) => { const up = n(x.totals, a), all = n(x.totals, b); return up === null || !all ? null : up / all; }, 1];
const CATCHER = [['Targets', ...each('targets')], ['Catches', ...each('receptions')], ['Yards', ...each('rec_yds', 0)], ['TD', ...each(['rec_tds', 'rush_tds'], 2)], ['Share of targets', ...share('targets', 'team_targets')], ['Air yards', ...each('receiving_air_yards', 0)]];
/** What each position does, a game he played in: [name, value(box), decimals, mark]. The first three stand for him when several positions share a table. */
export const DOES = Object.freeze({
  QB: [['Pass yards', ...each('pass_yds', 0)], ['Pass TD', ...each('pass_tds', 2)], ['Rush yards', ...each('rush_yds', 0)], ['INT', ...each('pass_ints', 2)], ['Completions', ...share('pass_cmp', 'pass_att')], ['Passes', ...each('pass_att')]],
  RB: [['Carries', ...each('rush_att')], ['Targets', ...each('targets')], ['Yards', ...each(['rush_yds', 'rec_yds'], 0)], ['TD', ...each(['rush_tds', 'rec_tds'], 2)], ['Share of carries', ...share('rush_att', 'team_rush_att')], ['Share of targets', ...share('targets', 'team_targets')]],
  WR: CATCHER, TE: CATCHER,
  DL: [['Sacks', ...each('def_sacks', 2)], ['Tackles', ...each('def_tackles_total')], ['For loss', ...each('def_tfl', 2)], ['QB hits', ...each('def_qb_hits', 2)], ['Forced fumbles', ...each('def_ff', 2)]],
  LB: [['Tackles', ...each('def_tackles_total')], ['Solo', ...each('def_tackles_solo')], ['For loss', ...each('def_tfl', 2)], ['Sacks', ...each('def_sacks', 2)], ['Passes defended', ...each('def_pass_def', 2)]],
  DB: [['Tackles', ...each('def_tackles_total')], ['Solo', ...each('def_tackles_solo')], ['Passes defended', ...each('def_pass_def', 2)], ['INT', ...each('def_ints', 2)], ['For loss', ...each('def_tfl', 2)]],
  PK: [['Field goals', ...each('fg_made')], ['Made', ...share('fg_made', 'fg_att')], ['From 50+', ...each('fg_made_50plus', 2)], ['Extra points', ...each('xp_made')]],
  PN: [['Punts', ...each('punts')], ['Yards a punt', ...mean('punt_yds', 'punts')], ['Inside the 20', ...each('punt_inside20')]],
});
const shown = (v, d, mark = '') => `${v.toFixed(d).replace('-', '−')}${mark}`;
/** The value a share of the way through a list, between its neighbors when it falls between them. */
export function quantile(values, share_) { const a = [...values].sort((x, y) => x - y), at = (a.length - 1) * share_, lo = Math.floor(at); return a.length ? a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (at - lo) : null; }
/** The middle half of his scored regular-season games: { from, to, middle, spread }. spread: how wide that is against his middle game, so 0 is the same every week. null under six games. */
export function usualRange(p, through) {
  const got = p.finishes.filter((f) => f.week <= through && f.points !== null).map((f) => f.points); if (got.length < 6) return null;
  const from = quantile(got, 0.25), to = quantile(got, 0.75), middle = quantile(got, 0.5); return { from, to, middle, spread: middle > 0 ? (to - from) / middle : null, games: got.length };
}
let kept = null;
/** NFL box scores for the regular season, once for each copy of the league. null when this copy has none. */
function boxes(index) { const book = statisticsBook(); if (kept?.index !== index) kept = { index, box: book && book.season === index.season ? boxTotals(book, book.season, 1, index.regularThrough, (id) => index.byId.get(id)?.pos) : null }; return kept.box; }
/** pos: the position the table is narrowed to, or 'all': then each of his statistics has a column of its own. */
export function formColumns(d, pos) {
  const { index } = d, box = boxes(index), trends = new Map(), trend = (r) => { if (!trends.has(r.id)) trends.set(r.id, r.player ? recentForm(r.player) : null); return trends.get(r.id); }, range = (r) => (r.player ? usualRange(r.player, index.regularThrough) : null), of = (r) => box?.byId.get(r.id) ?? null;
  const weeks = weeksText(1, index.regularThrough), cell = (r, [, value, digits, mark]) => { const b = of(r), v = b ? value(b) : null; return v === null ? null : shown(v, digits, mark); };
  const list = Object.hasOwn(DOES, pos) ? DOES[pos] : null, missing = () => (box ? none('No NFL statistics') : small('Not in this copy'));
  return {
    gms: { label: 'Games', num: true, sortValue: (r) => r.player?.games ?? null, render: (r) => (r.player?.games ? String(r.player.games) : none('No games')) },
    apr: { label: 'PPG rank', num: true, sortValue: (r) => r.player?.ppgRank?.rank ?? null, render: (r) => (r.player?.ppgRank ? r.pos + r.player.ppgRank.rank : none('Too few games to rank')) },
    tr: { label: 'Trend', sub: 'last 4 against before', num: true, sortValue: (r) => { const t = trend(r); return t ? t.lately - t.before : null; }, render: (r) => { const t = trend(r); if (!t) return none('Fewer than eight games'); const by = t.lately - t.before, word = t.turn > 0 ? 'up' : t.turn < 0 ? 'down' : 'not clear';
      return h('span', { class: `mx-trend${t.turn ? '' : ' is-flat'}`, title: `${one(t.lately)} a game over his last four, ${one(t.before)} in the ${t.games - 4} before.${t.turn ? ' Fewer than one group of four games in ten is that far out.' : ' His other games vary by this much too, so it isn’t clear.'}` }, h('span', { 'aria-hidden': 'true' }, t.turn > 0 ? '▲ ' : t.turn < 0 ? '▼ ' : ''), h('b', null, `${by > 0 ? '+' : ''}${one(by)}`), small(` ${word}`)); } },
    con: { label: 'Usual range', sub: 'middle half of games', num: true, sortValue: (r) => { const x = range(r); return x?.spread == null ? null : -x.spread; }, render: (r) => { const x = range(r); return x ? h('span', { title: `Half of his ${x.games} games were in this range. His middle game was ${one(x.middle)}.` }, `${Math.round(x.from)}–${Math.round(x.to)}`) : none('Fewer than six games'); } },
    ...(list ? Object.fromEntries(list.map((s, i) => [`st${i}`, { label: s[0], num: true, sortValue: (r) => { const b = of(r); return b ? s[1](b) : null; }, render: (r) => cell(r, s) ?? missing() }])) : {}),
    key: { label: 'Main statistics', sub: `NFL, ${weeks}`, render: (r) => { const some = (DOES[r.pos] ?? []).slice(0, 3).map((s) => [cell(r, s), s[0]]).filter(([v]) => v !== null); return some.length ? h('span', { class: 'mx-does' }, some.map(([v, word]) => h('span', null, h('b', null, v), small(` ${word}`)))) : missing(); } },
  };
}
/** The columns the position's own statistics take, in place of the one that sums them up. */
export const doesKeys = (pos) => (Object.hasOwn(DOES, pos) ? DOES[pos].map((_, i) => `st${i}`) : ['key']);
