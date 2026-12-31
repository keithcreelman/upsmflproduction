// How a player has scored: how much, lately, how steadily, and doing what. The columns of the roster's Performance view. Everything here is already on record: UPS
// scores by week, and NFL box scores and play-by-play saved with this version. There is no forecast and no rating made up for the page. Expected points come from the saved record (expected_points.js).
import { h } from '../../lib/dom.js';
import { recentForm } from '../../data/player_stats.js';
import { boxTotals, statisticsBook, teamWeeks } from '../../data/statistics_model.js';
import { GAME_NOTE, aGame } from '../../data/games.js';
import { FIGURES, SHOWS, efficiencySums, figureOf, margin, middleOf } from '../../data/efficiency.js';
import { CHANCES, PRODUCTION, STATS, ZONE, ZONE_POS } from '../../data/football_stats.js';
import { NO_RUSHES, redZoneSums, zoneTo } from '../../data/red_zone.js';
import { NoShare, covered } from '../kit/cover.js';
import { expectedColumns } from '../kit/expected.js';
import { rateLeast } from '../../data/minimums.js';
import { TEAM_LEAST } from '../../data/shares.js';
import { CATEGORIES, STARTABLE_LEAST, availability, playedWeeks, scoreLadder, scoringSplit, startersAWeek, startableWeeks, topTwelveWeeks, usualSplit } from '../../data/starter_level.js';
import { SplitBar, splitWords } from '../player/split.js';
import { none } from './parts.js';
import { small } from './desk.js';
import { SPLITS } from './roster_presets.js';
import { plural } from '../../format/index.js';
import { halfUpText } from '../../data/half_up.js';

const one = (v) => halfUpText(v).replace('-', '−');
/** What stands for a player when several positions share one cell: his own position's first three. */
const MAIN = { QB: ['passyds', 'passtd', 'rushyds'], RB: ['rush', 'tgt', 'td'], WR: ['tgt', 'recyds', 'td'], TE: ['tgt', 'recyds', 'td'], DL: ['sack', 'tkl', 'tfl'], LB: ['tkl', 'solo', 'tfl'], DB: ['tkl', 'solo', 'pd'], PK: ['fg', 'fgp', 'fg50'], PN: ['punts', 'pavg', 'in20'] };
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
function boxes(index) { const book = statisticsBook(); if (kept?.index !== index) kept = { index, box: book && book.season === index.season ? boxTotals(book, index, 1, index.regularThrough) : null }; return kept.box; }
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
  return positions.flatMap((pos) => SHOWS[pos].filter((k) => FIGURES[k].unit).map((k) => { const m = middleOf(k, pos, by, box.byId, (id) => index.byId.get(id)?.pos, rateLeast(pos, index.regularThrough)); return m ? [k, pos, asText(FIGURES[k], m.value), m.players] : null; }).filter(Boolean));
}
/** Efficiency and opportunity, each for the positions it means something at. A rate says how many plays it comes from, and says so when they are too few. early: show those too, each marked with how far off it could be. */
function efficiencyColumns(d, pos, early) {
  const { index } = d, box = boxes(index), by = plays(index), here = box && by, get = (k, r) => (here && r.pos in SHOWS ? figureOf(k, r.pos, by.get(r.id), box.byId.get(r.id)?.totals, { least: rateLeast(r.pos, index.regularThrough), small: early }) : null), top = pos in SHOWS && here ? new Map(middles(index, [pos]).map(([k, , text]) => [k, text])) : new Map();
  const missing = (r, k) => (!here ? small('Not in this copy') : none(FIGURES[k].pos.includes(r.pos) ? 'No plays on record' : 'Not for his position')), few = (f, got) => h('span', { class: 'mx-proj' }, small('Too few'), small(`${got.count} of ${rateLeast(f.pos.includes(pos) ? pos : f.pos[0], index.regularThrough)} ${f.unit}`));
  const cell = (k, r) => { const f = FIGURES[k], got = get(k, r); if (!got) return missing(r, k); if (got.value === null) return few(f, got); if (!got.enough) return h('span', { class: 'mx-proj' }, Early(k, got), small(`${got.count} ${f.unit}`)); return h('span', { class: 'mx-proj' }, h('b', null, asText(f, got.value)), small(`${got.count} ${f.unit}`)); };
  return {
    ...Object.fromEntries(Object.entries(FIGURES).map(([k, f]) => [k, { label: f.label, phoneLabel: f.short, menuLabel: `${f.pos.join(' and ')}: ${f.label.toLowerCase().replace('epa', 'EPA').replace('cpoe', 'CPOE')}`, num: true, ...(top.has(k) ? { sub: `NFL middle ${top.get(k)}` } : {}), sortValue: (r) => get(k, r)?.value ?? null, render: (r) => cell(k, r) }])),
    // several positions in one table: his own position's rate and chances, each named. It has no order, because one position's rate can't be set against another's
    ef: { label: 'Efficiency and chances', sub: 'by his position', sortable: false, render: (r) => { const list = SHOWS[r.pos]; if (!list) return none('Not kept for his position'); if (!here) return small('Not in this copy'); const parts = list.map((k) => [FIGURES[k], get(k, r), k]).filter(([, g]) => g); if (!parts.length) return none('No plays on record');
      return h('span', { class: 'mx-does' }, parts.map(([f, g, k]) => h('span', null, g.enough ? h('b', null, asText(f, g.value)) : g.value !== null ? Early(k, g) : small('Too few plays:'), small(g.value !== null ? ` ${/^[A-Z]{3}/.test(f.label) ? f.label : f.label.toLowerCase()} (${g.count})` : ` ${g.count} of ${rateLeast(r.pos, index.regularThrough)} ${f.unit}`)))); } },
  };
}
/** A rate from a small sample: lighter than one that can be compared, with a sign that says so and how far off it could be. */
const Early = (k, got) => { const f = FIGURES[k], by = margin(k, got.count), off = by === null ? null : `${by.toFixed(f.digits)}${f.mark ?? ''}`; return h('span', { class: 'mx-early', title: `Small sample: ${got.count} ${f.unit}.${off ? ` With so few plays, chance alone could easily move the rate by about ${off} either way.` : ''}` }, asText(f, got.value), off ? ` ±${off}` : small(' few'), h('span', { class: 'sr-only' }, ' small sample')); };
/** Positions with a heading of their own on the roster. Defenders and kickers share one, so theirs stays in the cell. */
const ALONE = new Set(['QB', 'RB', 'WR', 'TE']);
/** What UPS starters at the heading's one position did, for that heading: one category, or all four in words. null where the heading has more than one position. */
export function usualFor(rows, index, key = null) {
  const pos = rows[0]?.pos, u = ALONE.has(pos) && rows.every((r) => r.pos === pos) ? usualSplit(pos, index) : null; if (!u) return null;
  return key ? `UPS starters ${Math.round(u.share[key.slice(1)])}%` : `UPS starters: boom ${Math.round(u.share.boom)}%, startable only ${Math.round(u.share.start)}%, below ${Math.round(u.share.below)}%, bust ${Math.round(u.share.bust)}%`;
}
/** Each of the four on its own, to put players in order by: his percentage and count, beside what UPS starters at his position did. headed: the position's own heading already says what they did, so his cell doesn't repeat it. A player with few games is shown and not put in order. */
function splitColumns(index, pos, early, headed) {
  const ladder = scoreLadder(index)?.[pos], first = { boom: ladder ? `top ${ladder.boom} at ${pos}` : 'top quarter', start: ladder ? `not booms: ${ladder.boom + 1} to ${ladder.line} at ${pos}` : 'not booms', below: 'half or more', bust: 'under half' }, short = { boom: 'Boom', start: 'Startable only', below: 'Below starter', bust: 'Bust' };
  return Object.fromEntries(CATEGORIES.map(([k, name]) => [`c${k}`, { label: name, phoneLabel: short[k], sub: first[k], num: true, sortValue: (r) => { const t = scoringSplit(r.player, index); return t && (!t.few || early) ? t.share[k] : null; }, render: (r) => { const t = scoringSplit(r.player, index); if (!t) return none('No games'); const usual = usualSplit(r.pos, index), v = `${Math.round(t.share[k])}%`;
    return h('span', { class: 'mx-proj' }, h('span', null, t.few ? h('span', { class: 'mx-early' }, v) : h('b', null, v), small(` ${t.count[k]} of ${t.games}${t.few ? ', few' : ''}`)), usual && !(headed && ALONE.has(r.pos)) ? h('small', { class: 'fo-mu mx-usual' }, ` ${r.pos} starters ${Math.round(usual.share[k])}%`) : null); } }]));
}
let zones = null;
/** Rushes near the goal line for the same weeks: Map(id -> sums), or null when this copy has none. */
function redZone(index) { const book = statisticsBook(); if (zones?.index !== index || zones.book !== book) { const to = book?.season === index.season ? zoneTo(book, index.season, index.regularThrough) : null; zones = { index, book, to, by: to === null ? null : { sums: redZoneSums(book, index.season, 1, to), box: boxTotals(book, index, 1, to) } }; } return zones; }
/**
 * The NFL statistics, one column for each whatever the position. whole: the season's total instead of a game. A dash is a statistic his position doesn't have; "No data" and "No games" say
 * why a figure he could have isn't here; 0 means he had none.
 */
function statColumns(index, whole) {
  const box = boxes(index), of = (r) => box?.byId.get(r.id) ?? null, digits = (s) => (whole ? 0 : s.digits), gone = (r, here) => (!here ? small('Not in this copy') : small(r.player && playedWeeks(r.player, index).length ? 'No data' : 'No games')), other = () => none('Not a statistic for his position');
  const value = (s, r) => { const b = s.pos.includes(r.pos) ? of(r) : null; if (!b) return null; if (s.rate) return s.rate(b.totals); return whole ? s.amount(b.totals) : aGame(b, s.amount); };
  const out = Object.fromEntries(Object.entries(STATS).map(([k, s]) => [k, { label: s.label, menuLabel: s.name, sub: s.sub, num: true, sortValue: (r) => value(s, r), render: (r) => { if (!s.pos.includes(r.pos)) return other(); if (!of(r)) return gone(r, box); const v = value(s, r); return v === null ? (s.share && !of(r).chances ? NoShare() : small(s.rate ? 'None to count' : 'No data')) : covered(shown(v, s.rate ? s.digits : digits(s), s.mark), of(r)); } }]));
  const { by: near, to: zoned } = redZone(index), late = zoned !== null && zoned < index.regularThrough ? `through Week ${zoned}` : null, zone = (r) => near?.sums?.get(r.id) ?? (near?.box.byId.get(r.id)?.lines === 0 ? NO_RUSHES : null), field = { rz20: 'in20', rz10: 'in10', rz5: 'in5', rztd: 'td', kneel: 'kneels' };
  for (const [k, [label, sub, name]] of Object.entries(ZONE)) { const mine = (r) => ZONE_POS[k].includes(r.pos), part = (r) => near?.box.byId.get(r.id)?.chances?.rush_in20 ?? null, amount = (r) => { const z = mine(r) ? zone(r) : null, v = z ? (k === 'rzshare' ? part(r)?.share ?? null : z[field[k]]) : null; return typeof v !== 'number' ? null : whole || k === 'rzshare' ? v : aGame(near.box.byId.get(r.id), () => (near.box.byId.get(r.id).unscored ? null : v)); };
    out[k] = { label, menuLabel: name, sub: [sub, late].filter(Boolean).join(', ') || undefined, num: true, sortValue: amount, render: (r) => { if (!mine(r)) return other(); const z = zone(r), v = amount(r); if (!z) return gone(r, near); if (k === 'rzshare') { const c = part(r); return !c ? NoShare() : v === null ? h('span', { class: 'mx-early', title: `His team had under ${TEAM_LEAST}, too few for a share.` }, `${c.his} of ${c.team}`) : h('span', { class: 'mx-proj' }, h('b', null, `${Math.round(v)}%`), small(`${c.his} of ${c.team}`)); } return v === null ? small('No data') : shown(v, whole ? 0 : 1); } }; }
  return { ...out, main: { label: 'Main statistics', menuLabel: 'Main statistics, by his position', sub: whole ? 'season' : 'a game', sortable: false, render: (r) => { const list = (MAIN[r.pos] ?? []).map((k) => [value(STATS[k], r), STATS[k]]).filter(([v]) => v !== null); return list.length ? h('span', { class: 'mx-does' }, list.map(([v, s]) => h('span', null, h('b', null, shown(v, s.rate ? s.digits : digits(s), s.mark)), small(` ${s.label}`)))) : gone(r, box); } } };
}
/** The weeks the red-zone figures here cover, in words, or '' when there are none. */
export const zoneWeeks = (index) => { const { to } = redZone(index); return to === null ? '' : `${index.season}, ${to === 1 ? 'Week 1' : `Weeks 1–${to}`}`; };
/** Is this column an amount, which can be read a game or for the season? */
export const isAmount = (k) => k === 'main' || Boolean(STATS[k]?.amount) || (Object.hasOwn(ZONE, k) && k !== 'rzshare');
/** pos: the position the table is narrowed to, or 'all'. early: small samples are showing. whole: amounts are the season's total, not a game. */
export function formColumns(d, pos, early = false, headed = false, whole = false) {
  const { index } = d, trends = new Map(), trend = (r) => { if (!trends.has(r.id)) trends.set(r.id, r.player ? recentForm(r.player) : null); return trends.get(r.id); }, range = (r) => (r.player ? usualRange(r.player, index) : null);
  return {
    gms: { label: 'Games played', phoneLabel: 'Played', sub: 'of his team’s', num: true, sortValue: (r) => { const a = r.player ? gamesOf(r.player, index) : null; return a ? a.share : null; }, render: (r) => { const a = r.player ? gamesOf(r.player, index) : null, got = r.player ? playedWeeks(r.player, index).length : null; return !got ? none('No games') : !a ? h('span', { title: 'No NFL team has him now, so there is no count of games he missed.' }, String(got)) : h('span', { title: a.missed.length ? `No MFL score in Week ${a.missed.join(', ')}. MFL doesn’t say why.` : 'He missed none.' }, `${a.played} of ${a.of}`); } },
    apr: { label: 'PPG rank', num: true, sortValue: (r) => r.player?.ppgRank?.rank ?? null, render: (r) => (r.player?.ppgRank ? r.pos + r.player.ppgRank.rank : none('Too few games to rank')) },
    tr: { label: 'Trend', sub: 'last 4 vs. earlier games', num: true, sortValue: (r) => { const t = trend(r); return t ? t.lately - t.before : null; }, render: (r) => { const t = trend(r); if (!t) return none('Fewer than eight games'); const by = t.lately - t.before, word = t.turn > 0 ? 'up' : t.turn < 0 ? 'down' : 'not clear';
      return h('span', { class: `mx-trend${t.turn ? '' : ' is-flat'}`, title: `${one(t.lately)} a game over his last four, ${one(t.before)} in the ${t.games - 4} before.${t.turn ? ' Fewer than one group of four games in ten is that far out.' : ' His other games vary by this much too, so it isn’t clear.'}` }, h('span', { 'aria-hidden': 'true' }, t.turn > 0 ? '▲ ' : t.turn < 0 ? '▼ ' : ''), h('b', null, `${by > 0 ? '+' : ''}${one(by)}`), small(` ${word}`)); } },
    con: { label: 'Usual range', sub: 'middle half of games', num: true, sortValue: (r) => { const x = range(r); return x?.spread == null ? null : -x.spread; }, render: (r) => { const x = range(r); return x ? h('span', { title: `Half of his ${x.games} games were in this range. His middle game was ${one(x.middle)}.` }, `${Math.round(x.from)}–${Math.round(x.to)}`) : none('Fewer than six games'); } },
    stw: { label: 'Startable weeks', phoneLabel: 'Startable wks', sub: startersAWeek(index)?.[pos] ? `boom + startable only, top ${startersAWeek(index)[pos]} at ${pos}` : 'boom + startable only', num: true, sortValue: (r) => { const t = startableWeeks(r.player, index); return t && (!t.few || early) ? t.share : null; }, render: (r) => { const t = startableWeeks(r.player, index), four = t && scoringSplit(r.player, index); return t ? h('span', { class: 'split-cell', title: `${plural(t.top, 'week')} in the top ${t.line} at ${r.pos}, about how many UPS teams start, of the ${plural(t.games, 'game')} he played. Games he missed aren’t in it.${four ? ` ${splitWords(four)}.` : ''}${t.few ? ` Under ${STARTABLE_LEAST} games, so he isn’t put in order.` : ''}` }, h('span', null, t.few ? h('span', { class: 'mx-early' }, `${Math.round(t.share)}%`) : h('b', null, `${Math.round(t.share)}%`), small(` ${t.top} of ${t.games}${t.few ? ', few' : ''}`, h('span', { class: 'mx-long' }, t.few ? ' games' : ' played'))), four ? [SplitBar(four), h('span', { class: 'sr-only' }, ` ${splitWords(four)}`)] : null) : none('No games'); } },
    ...splitColumns(index, pos, early, headed),
    ...efficiencyColumns(d, pos, early),
    ...expectedColumns(index, (r) => r.player),
    ...statColumns(index, whole),
    t12: { label: 'Top-12 Weeks', phoneLabel: 'Top-12 wks', sub: 'of his games, QB only', num: true, sortValue: (r) => { const t = topTwelveWeeks(r.player, index); return t && (!t.few || early) ? t.share : null; }, render: (r) => { if (r.pos !== 'QB') return none('For quarterbacks only'); const t = topTwelveWeeks(r.player, index); return t ? h('span', { title: `He finished among the week’s top 12 NFL quarterbacks in ${t.top} of the ${plural(t.games, 'game')} he played, in UPS points, whether or not a UPS team started him.${t.few ? ` Under ${STARTABLE_LEAST} games, so he isn’t put in order.` : ''}` }, t.few ? h('span', { class: 'mx-early' }, `${Math.round(t.share)}%`) : h('b', null, `${Math.round(t.share)}%`), small(` ${t.top} of ${t.games}${t.few ? ', few' : ''}`)) : small('No games'); } },
  };
}
/** The columns that stand where a view has '*': the chosen position's own. how: 'game', what he does, 'plays', his chances and what he made of them, or 'split', his games in four parts. A table of several offensive positions has none of the first kind. */
export const doesKeys = (pos, how = 'game') => [...(pos === 'QB' && how !== 'plays' ? ['t12'] : []), ...(how === 'split' ? SPLITS : how === 'plays' ? CHANCES[pos] ?? (pos === 'all' || pos === 'OFF' ? ['ef'] : []) : PRODUCTION[pos] ?? [])];
/** Does a position have rates from play-by-play, and does it have chances to show at all? */
export const hasPlays = (pos) => pos === 'all' || pos === 'OFF' || Object.hasOwn(SHOWS, pos), hasChances = (pos) => hasPlays(pos) || Object.hasOwn(CHANCES, pos), hasProduction = (pos) => Object.hasOwn(PRODUCTION, pos);
