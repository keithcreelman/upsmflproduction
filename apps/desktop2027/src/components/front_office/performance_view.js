// How a player has scored: how much, lately, how steadily, and doing what. The columns of the roster's Performance view. Everything here is already on record: UPS
// scores by week, and NFL box scores and play-by-play saved with this version. There is no forecast, no expected fantasy points and no rating made up for the page.
import { h } from '../../lib/dom.js';
import { recentForm } from '../../data/player_stats.js';
import { boxTotals, statisticsBook, teamWeeks } from '../../data/statistics_model.js';
import { FIGURES, LEAST, SHOWS, efficiencySums, figureOf, margin, middleOf } from '../../data/efficiency.js';
import { CATEGORIES, STARTABLE_LEAST, availability, playedWeeks, scoreLadder, scoringSplit, startersAWeek, startableWeeks, usualSplit } from '../../data/starter_level.js';
import { SplitBar, splitWords } from '../player/split.js';
import { weeksText } from '../standings/as_of.js';
import { none } from './parts.js';
import { small } from './desk.js';
import { SPLITS } from './roster_presets.js';
import { plural } from '../../format/index.js';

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
export function usualRange(p, index) {
  const got = playedWeeks(p, index).map((f) => f.points); if (got.length < 6) return null;
  const from = quantile(got, 0.25), to = quantile(got, 0.75), middle = quantile(got, 0.5); return { from, to, middle, spread: middle > 0 ? (to - from) / middle : null, games: got.length };
}
let kept = null;
/** NFL box scores for the regular season, once for each copy of the league. null when this copy has none. */
function boxes(index) { const book = statisticsBook(); if (kept?.index !== index) kept = { index, box: book && book.season === index.season ? boxTotals(book, book.season, 1, index.regularThrough, (id) => index.byId.get(id)?.pos) : null }; return kept.box; }
let teams = null;
/** The teams he may have been on in a week he has no line for: the one before it and the one after it, or today's when there is none after. */
function teamsNear(index, { id, team }) {
  const book = statisticsBook(); if (teams?.season !== index.season || teams.book !== book) teams = { season: index.season, book, by: book ? teamWeeks(book, index.season) : null };
  const lines = teams.by?.get(id) ?? []; return (week) => [lines.filter(([w]) => w <= week).at(-1)?.[1], lines.find(([w]) => w > week && w <= index.through)?.[1] ?? team].filter(Boolean);
}
/** How many of his NFL team's games he played in the weeks the index covers. */
export const gamesOf = (p, index) => availability(p, index, teamsNear(index, p));
let sums = null;
/** Play-by-play sums for the same weeks. null when this copy has none. */
function plays(index) { const book = statisticsBook(); if (sums?.index !== index) sums = { index, by: book && book.season === index.season ? efficiencySums(book, index.season, 1, index.regularThrough, (id) => index.byId.get(id)?.pos) : null }; return sums.by; }
const signed = (v, d) => { const t = Math.abs(v).toFixed(d); return Number(t) === 0 ? t : `${v > 0 ? '+' : '−'}${t}`; }, asText = (f, v) => `${f.signed ? signed(v, f.digits) : v.toFixed(f.digits)}${f.mark ?? ''}`;
/** The middle player at a position, in words, for each rate that has one: [[key, position, text, players]]. */
export function middles(index, positions = Object.keys(SHOWS)) {
  const box = boxes(index), by = plays(index); if (!box || !by) return [];
  return positions.flatMap((pos) => SHOWS[pos].filter((k) => FIGURES[k].unit).map((k) => { const m = middleOf(k, pos, by, box.byId, (id) => index.byId.get(id)?.pos); return m ? [k, pos, asText(FIGURES[k], m.value), m.players] : null; }).filter(Boolean));
}
/** Efficiency and opportunity, each for the positions it means something at. A rate says how many plays it comes from, and says so when they are too few. early: show those too, each marked with how far off it could be. */
function efficiencyColumns(d, pos, early) {
  const { index } = d, box = boxes(index), by = plays(index), here = box && by, get = (k, r) => (here && r.pos in SHOWS ? figureOf(k, r.pos, by.get(r.id), box.byId.get(r.id)?.totals, early) : null), top = pos in SHOWS && here ? new Map(middles(index, [pos]).map(([k, , text]) => [k, text])) : new Map();
  const missing = (r, k) => (!here ? small('Not in this copy') : none(FIGURES[k].pos.includes(r.pos) ? 'No plays on record' : 'Not for his position')), few = (f, got) => h('span', { class: 'mx-proj' }, small('Too few'), small(`${got.count} ${f.unit}`));
  const cell = (k, r) => { const f = FIGURES[k], got = get(k, r); if (!got) return missing(r, k); if (got.value === null) return few(f, got); if (!got.enough) return h('span', { class: 'mx-proj' }, Early(k, got), small(`${got.count} ${f.unit}`)); const games = box.byId.get(r.id).games; return h('span', { class: 'mx-proj' }, h('b', null, asText(f, got.value)), f.unit ? small(`${got.count} ${f.unit}`) : f.part ? null : small(`${one(got.value / games)} a game`)); };
  return {
    ...Object.fromEntries(Object.entries(FIGURES).map(([k, f]) => [k, { label: f.label, phoneLabel: f.short, menuLabel: `${f.pos.join(' and ')}: ${f.label.toLowerCase().replace('epa', 'EPA').replace('cpoe', 'CPOE')}`, num: true, ...(top.has(k) ? { sub: `NFL middle ${top.get(k)}` } : {}), sortValue: (r) => get(k, r)?.value ?? null, render: (r) => cell(k, r) }])),
    // several positions in one table: his own position's rate and chances, each named. It has no order, because one position's rate can't be set against another's
    ef: { label: 'Efficiency and chances', sub: 'by his position', sortable: false, render: (r) => { const list = SHOWS[r.pos]; if (!list) return none('Not kept for his position'); if (!here) return small('Not in this copy'); const parts = [list[0], ...list.filter((k) => !FIGURES[k].unit && k !== 'ctgt')].map((k) => [FIGURES[k], get(k, r)]).filter(([, g]) => g); if (!parts.length) return none('No plays on record');
      return h('span', { class: 'mx-does' }, parts.map(([f, g]) => h('span', null, g.enough ? h('b', null, asText(f, g.value)) : g.value !== null ? Early(list[0], g) : small('Too few plays:'), small(g.value !== null ? ` ${f.short === 'EPA' ? f.label : f.label.toLowerCase()}${f.unit ? ` (${g.count})` : ''}` : ` ${g.count} of ${LEAST[r.pos]} ${f.unit}`)))); } },
  };
}
/** A rate from a small sample: lighter than one that can be compared, with a sign that says so and how far off it could be. */
const Early = (k, got) => { const f = FIGURES[k], by = margin(k, got.count), off = by === null ? null : `${by.toFixed(f.digits)}${f.mark ?? ''}`; return h('span', { class: 'mx-early', title: `Small sample: ${got.count} ${f.unit}.${off ? ` With so few plays, chance alone could easily move the rate by about ${off} either way.` : ''}` }, asText(f, got.value), off ? ` ±${off}` : small(' few'), h('span', { class: 'sr-only' }, ' small sample')); };
/** Positions with a heading of their own on the roster. Defenders and kickers share one, so theirs stays in the cell. */
const ALONE = new Set(['QB', 'RB', 'WR', 'TE']);
/** What UPS starters at the heading's one position did, for that heading: one category, or all four in words. null where the heading has more than one position. */
export function usualFor(rows, index, key = null) {
  const pos = rows[0]?.pos, u = ALONE.has(pos) && rows.every((r) => r.pos === pos) ? usualSplit(pos, index) : null; if (!u) return null;
  return key ? `UPS starters ${Math.round(u.share[key.slice(1)])}%` : `UPS starters: boom ${Math.round(u.share.boom)}%, startable ${Math.round(u.share.start)}%, below ${Math.round(u.share.below)}%, bust ${Math.round(u.share.bust)}%`;
}
/** Each of the four on its own, to put players in order by: his percentage and count, beside what UPS starters at his position did. headed: the position's own heading already says what they did, so his cell doesn't repeat it. A player with few games is shown and not put in order. */
function splitColumns(index, pos, early, headed) {
  const ladder = scoreLadder(index)?.[pos], first = { boom: ladder ? `top ${ladder.boom} at ${pos}` : 'top quarter', start: ladder ? `not booms: ${ladder.boom + 1} to ${ladder.line} at ${pos}` : 'not booms', below: 'half or more', bust: 'under half' }, short = { boom: 'Boom', start: 'Startable only', below: 'Below starter', bust: 'Bust' };
  return Object.fromEntries(CATEGORIES.map(([k, name]) => [`c${k}`, { label: k === 'start' ? 'Startable only' : name, phoneLabel: short[k], sub: first[k], num: true, sortValue: (r) => { const t = scoringSplit(r.player, index); return t && (!t.few || early) ? t.share[k] : null; }, render: (r) => { const t = scoringSplit(r.player, index); if (!t) return none('No games'); const usual = usualSplit(r.pos, index), v = `${Math.round(t.share[k])}%`;
    return h('span', { class: 'mx-proj' }, h('span', null, t.few ? h('span', { class: 'mx-early' }, v) : h('b', null, v), small(` ${t.count[k]} of ${t.games}${t.few ? ', few' : ''}`)), usual && !(headed && ALONE.has(r.pos)) ? h('small', { class: 'fo-mu mx-usual' }, ` ${r.pos} starters ${Math.round(usual.share[k])}%`) : null); } }]));
}
/** pos: the position the table is narrowed to, or 'all': then each of his statistics has a column of its own. early: small samples are showing. */
export function formColumns(d, pos, early = false, headed = false) {
  const { index } = d, box = boxes(index), trends = new Map(), trend = (r) => { if (!trends.has(r.id)) trends.set(r.id, r.player ? recentForm(r.player) : null); return trends.get(r.id); }, range = (r) => (r.player ? usualRange(r.player, index) : null), of = (r) => box?.byId.get(r.id) ?? null;
  const weeks = weeksText(1, index.regularThrough), cell = (r, [, value, digits, mark]) => { const b = of(r), v = b ? value(b) : null; return v === null ? null : shown(v, digits, mark); };
  const list = Object.hasOwn(DOES, pos) ? DOES[pos] : null, missing = () => (box ? none('No NFL statistics') : small('Not in this copy'));
  return {
    gms: { label: 'Games played', phoneLabel: 'Played', sub: 'of his team’s', num: true, sortValue: (r) => { const a = r.player ? gamesOf(r.player, index) : null; return a ? a.share : null; }, render: (r) => { const a = r.player ? gamesOf(r.player, index) : null, got = r.player ? playedWeeks(r.player, index).length : null; return !got ? none('No games') : !a ? h('span', { title: 'No NFL team has him now, so there is no count of games he missed.' }, String(got)) : h('span', { title: a.missed.length ? `No MFL score in Week ${a.missed.join(', ')}. MFL doesn’t say why.` : 'He missed none.' }, `${a.played} of ${a.of}`); } },
    apr: { label: 'PPG rank', num: true, sortValue: (r) => r.player?.ppgRank?.rank ?? null, render: (r) => (r.player?.ppgRank ? r.pos + r.player.ppgRank.rank : none('Too few games to rank')) },
    tr: { label: 'Trend', sub: 'last 4 vs. earlier games', num: true, sortValue: (r) => { const t = trend(r); return t ? t.lately - t.before : null; }, render: (r) => { const t = trend(r); if (!t) return none('Fewer than eight games'); const by = t.lately - t.before, word = t.turn > 0 ? 'up' : t.turn < 0 ? 'down' : 'not clear';
      return h('span', { class: `mx-trend${t.turn ? '' : ' is-flat'}`, title: `${one(t.lately)} a game over his last four, ${one(t.before)} in the ${t.games - 4} before.${t.turn ? ' Fewer than one group of four games in ten is that far out.' : ' His other games vary by this much too, so it isn’t clear.'}` }, h('span', { 'aria-hidden': 'true' }, t.turn > 0 ? '▲ ' : t.turn < 0 ? '▼ ' : ''), h('b', null, `${by > 0 ? '+' : ''}${one(by)}`), small(` ${word}`)); } },
    con: { label: 'Usual range', sub: 'middle half of games', num: true, sortValue: (r) => { const x = range(r); return x?.spread == null ? null : -x.spread; }, render: (r) => { const x = range(r); return x ? h('span', { title: `Half of his ${x.games} games were in this range. His middle game was ${one(x.middle)}.` }, `${Math.round(x.from)}–${Math.round(x.to)}`) : none('Fewer than six games'); } },
    stw: { label: 'Startable weeks', phoneLabel: 'Startable', sub: startersAWeek(index)?.[pos] ? `boom + startable, top ${startersAWeek(index)[pos]} at ${pos}` : 'boom + startable', num: true, sortValue: (r) => { const t = startableWeeks(r.player, index); return t && (!t.few || early) ? t.share : null; }, render: (r) => { const t = startableWeeks(r.player, index), four = t && scoringSplit(r.player, index); return t ? h('span', { class: 'split-cell', title: `${plural(t.top, 'week')} in the top ${t.line} at ${r.pos}, about how many UPS teams start, of the ${plural(t.games, 'game')} he played. Games he missed aren’t in it.${four ? ` ${splitWords(four)}.` : ''}${t.few ? ` Under ${STARTABLE_LEAST} games, so he isn’t put in order.` : ''}` }, h('span', null, t.few ? h('span', { class: 'mx-early' }, `${Math.round(t.share)}%`) : h('b', null, `${Math.round(t.share)}%`), small(` ${t.top} of ${t.games}${t.few ? ', few' : ''}`, h('span', { class: 'mx-long' }, t.few ? ' games' : ' played'))), four ? [SplitBar(four), h('span', { class: 'sr-only' }, ` ${splitWords(four)}`)] : null) : none('No games'); } },
    ...splitColumns(index, pos, early, headed),
    ...efficiencyColumns(d, pos, early),
    ...(list ? Object.fromEntries(list.map((s, i) => [`st${i}`, { label: s[0], num: true, sortValue: (r) => { const b = of(r); return b ? s[1](b) : null; }, render: (r) => cell(r, s) ?? missing() }])) : {}),
    key: { label: 'Main statistics', sub: `NFL, ${weeks}`, render: (r) => { const some = (DOES[r.pos] ?? []).slice(0, 3).map((s) => [cell(r, s), s[0]]).filter(([v]) => v !== null); return some.length ? h('span', { class: 'mx-does' }, some.map(([v, word]) => h('span', null, h('b', null, v), small(` ${word}`)))) : missing(); } },
  };
}
/** The columns the position's own statistics take, in place of the one that sums them up. how: 'game', what he does a game, 'plays', how well and how often, or 'split', his games in four parts. */
export const doesKeys = (pos, how = 'game') => (how === 'split' ? SPLITS : how === 'plays' && (SHOWS[pos] || pos === 'all') ? SHOWS[pos] ?? ['ef'] : Object.hasOwn(DOES, pos) ? DOES[pos].map((_, i) => `st${i}`) : ['key']);
/** Positions whose plays are counted: nobody on defense, and no kickers. */
export const hasPlays = (pos) => pos === 'all' || Object.hasOwn(SHOWS, pos);
