// How a player has scored: how much, lately, how steadily, and doing what. The columns of the roster's Performance view. Everything here is already on record: UPS
// scores by week, and NFL box scores and play-by-play saved with this version. There is no forecast and no rating made up for the page. Expected points come from the saved record (expected_points.js).
import { h } from '../../lib/dom.js';
import { recentForm } from '../../data/player_stats.js';
import { boxTotals, statisticsBook } from '../../data/statistics_model.js';
import { GAME_NOTE, aGame, coverWords } from '../../data/games.js';
import { COUNTS, FIGURES, SHOWS, efficiencySums, figureOf, margin, middleOf } from '../../data/efficiency.js';
import { CHANCES, ONE, PRODUCTION, STATS, VOLUME, ZONE, ZONE_POS, volumeOf } from '../../data/football_stats.js';
import { NO_RUSHES, redZoneSums, zoneTo } from '../../data/red_zone.js';
import { GapDot, NoShare, covered } from '../kit/cover.js';
import { expectedColumns } from '../kit/expected.js';
import { rateLeast } from '../../data/minimums.js';
import { TEAM_LEAST } from '../../data/shares.js';
import { CATEGORIES, SMALL_SAMPLE, SMALL_WORDS, availability, leftOutWords, missedWords, playedWeeks, rosterWeeks, scoreLadder, scoringSplit, shareLeast, startersAWeek, startableWeeks, topTwelveWeeks, usualSplit } from '../../data/starter_level.js';
import { SplitBar, splitWords } from '../player/split.js';
import { none } from './parts.js';
import { small } from './desk.js';
import { weeksText } from '../standings/as_of.js';
import { SPLITS } from './roster_presets.js';
import { plural } from '../../format/index.js';
import { changeText, halfUpText } from '../../data/half_up.js';
import { PERCENT_LEAST, TREND_LEAST, percentText, trendGames, trendOf, trendSpan, trendWeeks } from '../../data/trend.js';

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
/** How often he was there to play, from the NFL's weekly rosters: null when none has him, undefined when this copy has none. */
const thereOf = (p, index) => { const weeks = rosterWeeks(statisticsBook(), index, p.id); return weeks === undefined ? undefined : availability(p, index, weeks); };
let sums = null;
/** Play-by-play sums for the same weeks. null when this copy has none. */
function plays(index) { const book = statisticsBook(); if (sums?.index !== index) sums = { index, by: book && book.season === index.season ? efficiencySums(book, index.season, 1, index.regularThrough, (id) => index.byId.get(id)?.pos) : null }; return sums.by; }
const signed = (v, d) => { const t = Math.abs(v).toFixed(d); return Number(t) === 0 ? t : `${v > 0 ? '+' : '−'}${t}`; }, asText = (f, v) => `${f.signed ? signed(v, f.digits) : v.toFixed(f.digits)}${f.mark ?? ''}`;
/** The middle player at a position, in words, for each rate that has one: [[key, position, text, players]]. */
export function middles(index, positions = Object.keys(SHOWS)) {
  const box = boxes(index), by = plays(index); if (!box || !by) return [];
  return positions.flatMap((pos) => Object.keys(FIGURES).filter((k) => FIGURES[k].unit && FIGURES[k].pos.includes(pos)).map((k) => { const m = middleOf(k, pos, by, box.byId, (id) => index.byId.get(id)?.pos, rateLeast(pos, index.regularThrough)); return m ? [k, pos, asText(FIGURES[k], m.value), m.players] : null; }).filter(Boolean));
}
/** Efficiency and opportunity, each for the positions it means something at. A rate says how many plays it comes from, and says so when they are too few. early: show those too, each marked with how far off it could be. */
function efficiencyColumns(d, pos, early) {
  const { index } = d, box = boxes(index), by = plays(index), here = box && by, get = (k, r) => (here && r.pos in SHOWS ? figureOf(k, r.pos, by.get(r.id), box.byId.get(r.id)?.totals, { least: rateLeast(r.pos, index.regularThrough), small: early }) : null), top = pos in SHOWS && here ? new Map(middles(index, [pos]).map(([k, , text]) => [k, text])) : new Map();
  const missing = (r, k) => (!here ? small('Not in this copy') : none(FIGURES[k].pos.includes(r.pos) ? 'No plays on record' : 'Not for his position')), few = (f, got) => h('span', { class: 'mx-proj' }, small('Too few'), small(`${got.count} of ${rateLeast(f.pos.includes(pos) ? pos : f.pos[0], index.regularThrough)}`, h('span', { class: 'fo-gm' }, ` ${f.unit}`)));
  const cell = (k, r) => { const f = FIGURES[k], got = get(k, r); if (!got) return missing(r, k); if (got.value === null) return few(f, got); if (!got.enough) return h('span', { class: 'mx-proj' }, Early(k, got), small(`${got.count} ${f.unit}`)); return h('span', { class: 'mx-proj' }, h('b', null, asText(f, got.value)), small(`${got.count} ${f.unit}`)); };
  return {
    ...Object.fromEntries(Object.entries(FIGURES).map(([k, f]) => [k, { label: f.label, phoneLabel: f.short, menuLabel: `${f.pos.join(' and ')}: ${(f.name ?? f.label).toLowerCase().replace('epa', 'EPA').replace('cpoe', 'CPOE')}`, num: true, ...(top.has(k) ? { sub: `NFL middle ${top.get(k)}` } : {}), sortValue: (r) => get(k, r)?.value ?? null, render: (r) => cell(k, r) }])),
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
/** Beside a count from under seven games. Not said on each row when nobody could have seven yet: the page says it once then. */
const smallTag = (t, index) => (t.small && index.regularThrough >= SMALL_SAMPLE ? ', small' : '');
/** Totals: how many of his games were startable, booms or busts. They grow with the games he played, so they can be sorted and are never a rank. */
const totalColumns = (index) => Object.fromEntries([['nstw', 'Startable weeks', (t) => t.count.boom + t.count.start], ['nboom', 'Boom weeks', (t) => t.count.boom], ['nbust', 'Bust weeks', (t) => t.count.bust]].map(([k, label, read]) => [k, { label, sub: 'how many, season', num: true, sortValue: (r) => { const t = scoringSplit(r.player, index); return t ? read(t) : null; }, render: (r) => { const t = scoringSplit(r.player, index); return t ? h('span', null, String(read(t)), small(` of ${t.games}`)) : none('No games'); } }]));
/** Players with the same share: more games first, then more booms, then fewer busts. */
const sameShare = (index) => (a, b) => { const x = scoringSplit(a.player, index), y = scoringSplit(b.player, index); return x && y ? y.games - x.games || y.count.boom - x.count.boom || x.count.bust - y.count.bust : 0; };
/** Each of the four on its own, to put players in order by: his percentage and count, beside what UPS starters at his position did. headed: the position's own heading already says what they did, so his cell doesn't repeat it. A player with few games is shown and not put in order. */
function splitColumns(index, pos, early, headed) {
  const ladder = scoreLadder(index)?.[pos], first = { boom: ladder ? `top ${ladder.boom} at ${pos}` : 'top quarter', start: ladder ? `not booms: ${ladder.boom + 1} to ${ladder.line} at ${pos}` : 'not booms', below: 'half or more', bust: 'under half' }, short = { boom: 'Boom', start: 'Startable only', below: 'Below starter', bust: 'Bust' };
  return Object.fromEntries(CATEGORIES.map(([k, name]) => [`c${k}`, { label: `${name} %`, phoneLabel: `${short[k]} %`, sub: first[k], num: true, lowFirst: k === 'bust', ties: sameShare(index), sortValue: (r) => { const t = scoringSplit(r.player, index); return t && (!t.few || early) ? t.share[k] : null; }, render: (r) => { const t = scoringSplit(r.player, index); if (!t) return none('No games'); const usual = usualSplit(r.pos, index), v = `${Math.round(t.share[k])}%`;
    return h('span', { class: 'mx-proj' }, h('span', null, t.few ? h('span', { class: 'mx-early' }, v) : h('b', null, v), small(` ${t.count[k]} of ${t.games}${smallTag(t, index)}`)), usual && !(headed && ALONE.has(r.pos)) ? h('small', { class: 'fo-mu mx-usual' }, ` ${r.pos} starters ${Math.round(usual.share[k])}%`) : null); } }]));
}
/** What only the play-by-play counts: end-zone targets, and field goals by distance as made of tried. Season totals for a kick, because three tries from 60 yards are a season's worth. */
function countColumns(index, whole) {
  // no plays on record is a zero only when his box score says he had no chance at one
  const by = plays(index), box = boxes(index), count = (c, r, read) => { const b = c.pos.includes(r.pos) && by ? box?.byId.get(r.id) : null, e = b ? by.get(r.id) : null; if (!b) return null; if (e) return read(e) ?? null; return b.totals[c.chance] === 0 ? 0 : null; }, tried = (c, r) => count(c, r, c.of), made = (c, r) => count(c, r, (e) => e[c.made]), amount = (c, r) => { const v = tried(c, r), b = box?.byId.get(r.id); return v === null ? null : whole ? v : aGame(b, () => (b.unscored ? null : v)); };
  return Object.fromEntries(Object.entries(COUNTS).map(([k, c]) => [k, { label: c.label, phoneLabel: c.short, menuLabel: c.name, sub: c.made ? 'made of tried, season' : undefined, num: true, sortValue: (r) => (c.made ? made(c, r) : amount(c, r)),
    render: (r) => { if (!c.pos.includes(r.pos)) return none('Not a statistic for his position'); const v = tried(c, r); if (v === null) return small(!by || !box ? 'Not in this copy' : r.player && playedWeeks(r.player, index).length ? 'No data' : 'No games');
      if (c.made) return v ? h('span', null, h('b', null, String(made(c, r))), small(` of ${v}`)) : small('None tried'); const a = amount(c, r); return a === null ? small('No data') : covered(shown(a, whole ? 0 : 2), box.byId.get(r.id)); } }]));
}
let volumes = null;
/** The two stretches volume is compared over: the last four weeks PPG covers that the saved statistics have too, and every week before. */
const volumeWeeks = (index) => trendWeeks(index, Math.min(index.regularThrough, statisticsBook()?.seasons[index.season]?.through ?? index.regularThrough));
/** Volume for every NFL player, once for each copy: { a game over the weeks PPG covers, his place among players at his position who can be ranked, and the standard change in it (trend.js) }. */
function volumeBook(index) {
  const book = statisticsBook(); if (volumes?.index === index && volumes.book === book) return volumes.by; const box = boxes(index), by = new Map(); volumes = { index, book, by: box ? by : null }; if (!box) return null;
  const weeks = volumeWeeks(index), [late, early] = weeks ? [weeks.recent, weeks.before].map(([a, b]) => boxTotals(book, index, a, b)) : [null, null];
  for (const p of index.players) { const mine = box.byId.get(p.id), read = volumeOf(p.pos), a = mine ? aGame(mine, read) : null, sides = [late, early].map((t) => t?.byId.get(p.id)), trend = trendOf({ now: aGame(sides[0], read), before: aGame(sides[1], read), games: sides.map((b) => b?.games ?? null), percentFrom: PERCENT_LEAST[p.pos] ?? null }); by.set(p.id, { value: a, enough: p.games >= index.ppgMinimum, trend, cover: mine, rank: null }); }
  for (const pos of Object.keys(VOLUME)) { const list = index.players.filter((p) => p.pos === pos && by.get(p.id).enough && by.get(p.id).value !== null).map((p) => by.get(p.id)); for (const x of list) x.rank = 1 + list.filter((y) => y.value > x.value + 1e-9).length; }
  return by;
}
/** Is one position on show, so volume can set the whole table's order? */
export const oneVolume = (pos) => pos !== 'IDP' && Object.hasOwn(VOLUME, pos), VOLUMES = Object.freeze(['vol', 'volt']);
/** Volume a game with his place at his position, and how his last four weeks compare with the ones before. inside: the table keeps its positions apart, so an order inside each of them means something. */
function volumeColumns(index, pos, inside) {
  const by = volumeBook(index), one_ = VOLUME[pos] ?? null, get = (r) => by?.get(r.id) ?? null, gone = (r) => (!by ? small('Not in this copy') : small(r.player && playedWeeks(r.player, index).length ? 'No data' : 'No games')), sortable = oneVolume(pos) || inside;
  return {
    vol: { label: one_?.name ?? 'Volume', phoneLabel: one_?.short ?? one_?.name ?? 'Volume', menuLabel: 'Volume a game: his chances, by position', sub: `${one_ ? one_.words : 'his chances'}, a game`, num: true, sortable, sortValue: (r) => { const x = get(r); return x?.enough ? x.value : null; }, render: (r) => { const x = get(r); if (!x || x.value === null) return gone(r); const v = one(x.value), words = `${v} ${VOLUME[r.pos].words}, a game.${x.rank ? '' : ` Under ${index.ppgMinimum} games, so he isn’t ranked.`}`;
      return h('span', { class: 'mx-proj', title: words }, x.enough ? h('b', null, v) : h('span', { class: 'mx-early' }, v), x.rank ? small(` ${r.pos}${x.rank}`) : null, x.cover.cover ? GapDot(coverWords(x.cover)) : null); } },
    volt: { label: `${one_?.name ?? 'Volume'}, last 4`, phoneLabel: 'Last 4 work', menuLabel: 'Volume over the last four weeks, against the weeks before', sub: volumeWeeks(index) ? trendSpan(volumeWeeks(index)) : 'from Week 5', num: true, sortable, sortValue: (r) => { const x = get(r); return x?.trend ? x.trend.exact : null; }, render: (r) => { const x = get(r); if (!x || x.value === null) return gone(r); const t = x.trend; if (!t) return h('span', { class: 'muted', title: `It takes ${TREND_LEAST[0]} games in the last four weeks and ${TREND_LEAST[1]} before them, with statistics.` }, 'Too few games');
      return h('span', { class: 'mx-proj', title: `${one(t.now)} a game, was ${one(t.before)}: ${changeText(t.by)}${percentText(t) ? `, ${percentText(t)}` : ''}. ${trendGames(t)}. It isn’t a forecast.` }, h('b', null, one(t.now)), small(` ${changeText(t.by)}`), small(` ${t.games[0]} vs. ${t.games[1]} games${t.small ? ', small' : ''}`)); } },
  };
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
export function formColumns(d, pos, early = false, headed = false, whole = false, inside = false) {
  const { index } = d, trends = new Map(), trend = (r) => { if (!trends.has(r.id)) trends.set(r.id, r.player ? recentForm(r.player) : null); return trends.get(r.id); }, range = (r) => (r.player ? usualRange(r.player, index) : null);
  return {
    gms: { label: 'Games', menuLabel: 'Games this season', sub: weeksText(1, index.regularThrough), num: true, sortValue: (r) => (r.player ? playedWeeks(r.player, index).length || null : null), render: (r) => { const got = r.player ? playedWeeks(r.player, index).length : null; return got ? String(got) : none('No games'); } },
    avl: { label: 'Availability', phoneLabel: 'Available', sub: 'of applicable games', num: true, ties: (a, b) => (thereOf(b.player, index)?.of ?? -1) - (thereOf(a.player, index)?.of ?? -1), sortValue: (r) => (r.player ? thereOf(r.player, index)?.share ?? null : null), render: (r) => { const a = r.player ? thereOf(r.player, index) : null; if (a === undefined) return small('Not in this copy'); if (!a) return none('No NFL roster has him this season'); const left = leftOutWords(a);
      return h('span', { class: 'mx-proj', title: [a.missed.length ? `Missed: ${missedWords(a)}.` : a.of ? 'He missed none.' : 'No game applies.', left ? `Weeks left out: ${left}.` : null].filter(Boolean).join(' ') }, a.share === null ? none('No game applies') : h('span', null, h('b', null, `${Math.round(a.share)}%`), small(` ${a.played} of ${a.of}${smallTag(a, index)}`)), left ? h('small', { class: 'fo-mu' }, ` Weeks left out: ${left}`) : null); } },
    apr: { label: 'PPG rank', num: true, sortValue: (r) => r.player?.ppgRank?.rank ?? null, render: (r) => (r.player?.ppgRank ? r.pos + r.player.ppgRank.rank : none('Too few games to rank')) },
    tr: { label: 'Trend', sub: 'last 4 vs. earlier games', num: true, sortValue: (r) => { const t = trend(r); return t ? t.lately - t.before : null; }, render: (r) => { const t = trend(r); if (!t) return none('Fewer than eight games'); const by = t.lately - t.before, word = t.turn > 0 ? 'up' : t.turn < 0 ? 'down' : 'not clear';
      return h('span', { class: `mx-trend${t.turn ? '' : ' is-flat'}`, title: `${one(t.lately)} a game over his last four, ${one(t.before)} in the ${t.games - 4} before.${t.turn ? ' Fewer than one group of four games in ten is that far out.' : ' His other games vary by this much too, so it isn’t clear.'}` }, h('span', { 'aria-hidden': 'true' }, t.turn > 0 ? '▲ ' : t.turn < 0 ? '▼ ' : ''), h('b', null, `${by > 0 ? '+' : ''}${one(by)}`), small(` ${word}`)); } },
    con: { label: 'Usual range', sub: 'middle half of games', num: true, sortValue: (r) => { const x = range(r); return x?.spread == null ? null : -x.spread; }, render: (r) => { const x = range(r); return x ? h('span', { title: `Half of his ${x.games} games were in this range. His middle game was ${one(x.middle)}.` }, `${Math.round(x.from)}–${Math.round(x.to)}`) : none('Fewer than six games'); } },
    stw: { label: 'Startable %', phoneLabel: 'Startable %', sub: startersAWeek(index)?.[pos] ? `boom + startable only, top ${startersAWeek(index)[pos]} at ${pos}` : 'boom + startable only', num: true, ties: sameShare(index), sortValue: (r) => { const t = startableWeeks(r.player, index); return t && (!t.few || early) ? t.share : null; }, render: (r) => { const t = startableWeeks(r.player, index), four = t && scoringSplit(r.player, index); return t ? h('span', { class: 'split-cell', title: `${plural(t.top, 'week')} in the top ${t.line} at ${r.pos}, about how many UPS teams start, of the ${plural(t.games, 'game')} he played. Games he missed aren’t in it.${four ? ` ${splitWords(four)}.` : ''}${t.few ? ` Under ${shareLeast(index)} games, so he isn’t ranked.` : ''}${t.small ? ` ${SMALL_WORDS}` : ''}` }, h('span', null, t.few ? h('span', { class: 'mx-early' }, `${Math.round(t.share)}%`) : h('b', null, `${Math.round(t.share)}%`), small(` ${t.top} of ${t.games}${smallTag(t, index)}`, h('span', { class: 'mx-long' }, smallTag(t, index) ? ' sample' : ' played'))), four ? [SplitBar(four), h('span', { class: 'sr-only' }, ` ${splitWords(four)}`)] : null) : none('No games'); } },
    ...splitColumns(index, pos, early, headed), ...totalColumns(index),
    ...efficiencyColumns(d, pos, early),
    ...expectedColumns(index, (r) => r.player, { pos }),
    ...statColumns(index, whole),
    ...countColumns(index, whole), ...volumeColumns(index, pos, inside),
    nt12: { label: 'Top-12 weeks', phoneLabel: 'Top-12 wks', sub: 'how many, QB only', num: true, sortValue: (r) => topTwelveWeeks(r.player, index)?.top ?? null, render: (r) => { if (r.pos !== 'QB') return none('For quarterbacks only'); const t = topTwelveWeeks(r.player, index); return t ? h('span', null, String(t.top), small(` of ${t.games}`)) : small('No games'); } },
    t12: { label: 'Top-12 %', sub: 'of his games, QB only', num: true, ties: (a, b) => { const x = topTwelveWeeks(a.player, index), y = topTwelveWeeks(b.player, index); return x && y ? y.games - x.games : 0; }, sortValue: (r) => { const t = topTwelveWeeks(r.player, index); return t && (!t.few || early) ? t.share : null; }, render: (r) => { if (r.pos !== 'QB') return none('For quarterbacks only'); const t = topTwelveWeeks(r.player, index); return t ? h('span', { title: `He finished among the week’s top 12 NFL quarterbacks in ${t.top} of the ${plural(t.games, 'game')} he played, in UPS points, whether or not a UPS team started him.${t.few ? ` Under ${shareLeast(index)} games, so he isn’t ranked.` : ''}${t.small ? ` ${SMALL_WORDS}` : ''}` }, t.few ? h('span', { class: 'mx-early' }, `${Math.round(t.share)}%`) : h('b', null, `${Math.round(t.share)}%`), small(` ${t.top} of ${t.games}${smallTag(t, index)}`)) : small('No games'); } },
  };
}
/** The columns that stand where a view has '*': the chosen position's own. how: 'one', the approved list for Performance; and for a view an owner saved before it, 'game', what he does, 'plays', his chances and what he made of them, or 'split', his games in four parts. */
export const doesKeys = (pos, how = 'game') => (how === 'one' ? (ONE[pos] ?? []) : [...(pos === 'QB' && how !== 'plays' ? ['t12'] : []), ...(how === 'split' ? SPLITS : how === 'plays' ? CHANCES[pos] ?? (pos === 'all' || pos === 'OFF' ? ['ef'] : []) : PRODUCTION[pos] ?? [])]);
/** Does a position have rates from play-by-play, and does it have chances to show at all? */
export const hasPlays = (pos) => pos === 'all' || pos === 'OFF' || Object.hasOwn(SHOWS, pos), hasChances = (pos) => hasPlays(pos) || Object.hasOwn(CHANCES, pos), hasProduction = (pos) => Object.hasOwn(PRODUCTION, pos);
