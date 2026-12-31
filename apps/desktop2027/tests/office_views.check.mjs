// The roster table's columns and the views an owner keeps: one meaning for each football statistic, nothing missing shown as a zero, Top-12 Weeks, the matchup rank
// adjusted for who a team has played, the colors it is drawn on, and what saving a view may and may not change. Expected figures are worked out by hand, or come from
// programs kept apart from this code (December 29, 2026).
import { sumNames } from '../src/data/shares.js';
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { APP, playerTokenCss, read as readFile } from './lib/files.mjs';
import { onPage, drawn, read, buttons } from './lib/planner_page.mjs';
import { officeTeam } from '../src/data/cap_team.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { ContractsTable } from '../src/components/front_office/contracts_table.js';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { store } from '../src/core/store.js';
import { nameTrouble } from '../src/data/saved_views.js';
import { setWhose, keepApart } from '../src/core/whose.js';
import { playerIndex } from '../src/data/player_index.js';
import { COUNTS, FIGURES } from '../src/data/efficiency.js';
import { CHANCES, MERGED, PRODUCTION, STATS, ZONE, ZONE_POS } from '../src/data/football_stats.js';
import { adjustedBefore, allowedBefore } from '../src/data/matchups.js';
import { CATEGORIES as FOUR, TOP_TWELVE, scoringSplit, topTwelveWeeks } from '../src/data/starter_level.js';
import { NAME_MOST, carriedNames, carryOver, columnsNow, currentView, newNameTrouble, ownViews, removeOwn, saveNew, seenCarried, updateOwn, useView } from '../src/data/office_views.js';
import { CATEGORIES, EVERY, LEAGUE_VIEWS, PLAYS, PRESETS, RENAMED, UPS_NAMES, SPLITS, VIEWS } from '../src/components/front_office/roster_presets.js';
import { formColumns } from '../src/components/front_office/performance_view.js';
import { Chip, givesUp, givesWords } from '../src/components/front_office/matchup_view.js';

const S = readPinnedProjection(APP), index = playerIndex(S), book = readStatistics(APP), near = (a, b, by, why = '') => assert.ok(Math.abs(a - b) <= by, `${why} ${a} is not ${b}`), twice = (list) => list.filter((x, i) => list.indexOf(x) !== i);
const POS = ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'], posOf = (k) => STATS[k]?.pos ?? ZONE_POS[k] ?? FIGURES[k]?.pos ?? COUNTS[k]?.pos;

// ---------- one statistic, one meaning ----------
test('one label, one name and one source for each football statistic, whatever the position', () => {
  const cols = [...Object.values(STATS).map((s) => [s.label, s.name]), ...Object.values(ZONE).map(([label, , name]) => [label, name]), ...Object.values(FIGURES).map((f) => [f.label, f.label])];
  assert.deepEqual(twice(cols.map(([label]) => label)), []); assert.deepEqual(twice(cols.map(([, name]) => name)), []);
  // every field of a box score has a number of its own, so two columns agree only when they read the same thing
  const fields = [...new Set(sumNames(Object.values(book.fields).flat()))], box = Object.fromEntries(fields.map((k, i) => [k, 1009 + i * i * 37 + i])), value = (s) => (s.amount ? s.amount(box) : s.rate(box));
  const got = [...Object.entries(STATS).map(([k, s]) => [k, value(s)]), ...['ypr', 'catchp'].map((k) => [k, FIGURES[k].of({}, box)])]; assert.ok(got.every(([, v]) => Number.isFinite(v)), 'every one reads fields that are saved');
  assert.deepEqual(twice(got.map(([, v]) => v.toFixed(9))), [], 'no two are the same figure under two names');
  for (const key of ['tgt', 'rec', 'rush']) for (const pos of ['all', 'RB', 'WR', 'TE']) onPage(() => assert.equal(formColumns({ index }, pos)[key].label, STATS[key].label, `${key} at ${pos}`));
  assert.deepEqual([STATS.tgt.pos, STATS.rec.pos, STATS.rush.pos], [['RB', 'WR', 'TE'], ['RB', 'WR', 'TE'], ['QB', 'RB', 'WR', 'TE']]);
});
test('a position is only offered statistics its saved box scores have', () => {
  for (const [k, s] of Object.entries(STATS)) for (const pos of s.pos) { const line = Object.fromEntries(sumNames(book.fields[pos]).map((f) => [f, 1])); assert.notEqual(s.amount ? s.amount(line) : s.rate(line), null, `${k} at ${pos}`); }
  for (const list of [PRODUCTION, CHANCES]) for (const [pos, keys] of Object.entries(list)) { assert.deepEqual(twice(keys), [], pos); for (const k of keys) for (const p of pos === 'IDP' ? ['DL', 'LB', 'DB'] : [pos]) assert.ok(posOf(k)?.includes(p), `${k} at ${p}`); }
});
test('the list of columns has each one once, in one category, and an old key leads to the one that took its place', () => {
  assert.deepEqual(twice(EVERY), []); assert.equal(CATEGORIES.length, 6); for (const k of [...Object.keys(STATS), ...Object.keys(ZONE), ...Object.keys(COUNTS), 'vol', 'volt', ...Object.keys(FIGURES), ...PLAYS, ...SPLITS, 't12', 'main']) assert.ok(EVERY.includes(k), k);
  for (const [old, now] of Object.entries(MERGED)) { assert.ok(EVERY.includes(now), `${old} to ${now}`); assert.ok(!EVERY.includes(old), old); }
  for (const views of [PRESETS, LEAGUE_VIEWS]) for (const [name, p] of Object.entries(views)) for (const [k] of p.columns ?? []) assert.ok(EVERY.includes(k), `${name}: ${k} can be taken out and never put back`);
});

// ---------- missing is not zero ----------
/** The columns drawn with the saved statistics in place, which only a private build has: a process of its own, so no other test sees them. A punter's punts inside the 20 are left out of that copy. */
const cells = (() => { let out = null; return () => { if (out) return out;
  const at = (f) => JSON.stringify(new URL(f, import.meta.url).href), run = spawnSync(process.execPath, ['--input-type=module', '-e', `import { registerHooks } from 'node:module';
const { APP } = await import(${at('./lib/files.mjs')}), { readStatistics, statisticsModule } = await import(${at('../scripts/lib/statistics_snapshot.mjs')}), made = readStatistics(APP), at20 = made.fields.PN.indexOf('punt_inside20'); made.fields.PN[at20] = 'not_saved'; const source = statisticsModule(made);
registerHooks({ load: (url, c, next) => (url.endsWith('/data/statistics_book.js') ? { format: 'module', shortCircuit: true, source } : next(url, c)) });
const { readPinnedProjection } = await import(${at('../scripts/lib/hosted_snapshot.mjs')}), { playerIndex } = await import(${at('../src/data/player_index.js')}), { formColumns, isAmount } = await import(${at('../src/components/front_office/performance_view.js')}), { onPage, drawn } = await import(${at('./lib/planner_page.mjs')});
const index = playerIndex(readPinnedProjection(APP)), box = new Set(readStatistics(APP).seasons[2026].players.filter(([, w]) => w.some((x) => x[0] <= index.regularThrough)).map(([id]) => String(id)));
const who = (id) => index.byId.get(id), idle = (pos) => index.players.find((p) => p.pos === pos && !box.has(p.id) && !p.finishes.some((f) => f.points !== null)).id, out = { idle: {}, busy: {}, whole: {}, amounts: [] };
const draw = (id, whole) => { const p = who(id), r = { id, pos: p.pos, name: p.name, team: p.team, player: p }; return Object.fromEntries(Object.entries(formColumns({ index }, 'all', false, false, whole)).map(([k, c]) => [k, [drawn(c.render(r)).textContent.replace(/\\s+/g, ' '), c.sortValue ? c.sortValue(r) : null]])); };
onPage(() => { for (const pos of ${JSON.stringify(POS)}) out.idle[pos] = draw(idle(pos)); for (const id of ['10700', '13589', '16161', '14832', '16212', '16680', '14985', '14225']) { out.busy[id] = { pos: who(id).pos, cells: draw(id) }; out.whole[id] = draw(id, true); } out.amounts = Object.keys(out.busy['10700'].cells).filter(isAmount); });
console.log(JSON.stringify(out));`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.equal(run.status, 0, run.stderr); return (out = JSON.parse(run.stdout)); }; })();
const FOOTBALL = [...Object.keys(STATS), ...Object.keys(ZONE), ...Object.keys(COUNTS), ...Object.keys(FIGURES)];
test('a player with no games: every column says so in words, none shows a figure and none can be put in order', () => {
  for (const [pos, row] of Object.entries(cells().idle)) for (const [k, [text, order]] of Object.entries(row)) {
    if (k === 'avl') { assert.match(text, /^0% 0 of \d+|^–No (NFL roster|game applies)/, `${pos}: none of the games he could have played is a real 0%`); continue; }
    assert.equal(order, null, `${pos} ${k} is put in order as ${order}`); assert.doesNotMatch(text, /\d%|\b0\b/, `${pos} ${k}: ${text}`); assert.match(text, /[a-z]{2}/i, `${pos} ${k} says nothing`);
    if (FOOTBALL.includes(k) && k !== 'ef' && !FIGURES[k]) assert.match(text, posOf(k).includes(pos) ? /^No games$/ : /^–Not a statistic for his position$/, `${pos} ${k}`);
  }
});
test('a player who has played: a statistic his position doesn’t have is a dash, and one it has is a figure, a real 0 among them', () => {
  let zeros = 0, unsaved = 0; for (const [id, { pos, cells: row }] of Object.entries(cells().busy)) for (const k of FOOTBALL) { const [text, order] = row[k];
    if (!posOf(k).includes(pos)) { assert.equal(order, null, `${id} ${k}`); assert.match(text, FIGURES[k] ? /^(–Not for his position|–No plays on record)$/ : /^–Not a statistic for his position$/, `${id} ${pos} ${k}: ${text}`); continue; }
    if (k === 'in20') { assert.deepEqual([text, order], ['No data', null], 'he has games, and this isn’t on record for them'); unsaved += 1; continue; }
    if (STATS[k]?.amount) { assert.equal(typeof order, 'number', `${id} ${k}`); assert.match(text, /^−?\d/, `${id} ${k}: ${text}`); if (order === 0) { zeros += 1; assert.match(text, /^0(\.0+)?$/); } }
  }
  assert.ok(zeros > 0, 'somebody had none of something, and it is a 0'); assert.equal(unsaved, 1);
});
test('a game or the season’s total: the same statistic both ways, and a rate is the same in either', () => {
  const { busy, whole, amounts } = cells(), games = (id) => book.seasons[2026].players.find(([n]) => String(n) === id)[1].filter((w) => w[0] <= 14).length;
  for (const [id, { cells: row }] of Object.entries(busy)) for (const k of [...Object.keys(STATS), ...Object.keys(ZONE)]) { const a = row[k][1], b = whole[id][k][1]; if (a === null) { assert.equal(b, null, `${id} ${k}`); continue; } near(b, amounts.includes(k) ? a * games(id) : a, 1e-6, `${id} ${k}`); }
  assert.ok(amounts.includes('main') && !amounts.includes('comp') && !amounts.includes('rzshare') && !amounts.includes('qepa'));
});
test('a copy without the statistics says so, and still puts nobody in order by them', () => onPage(() => {
  const cols = formColumns({ index }, 'all'), p = index.byId.get('16161'), r = { id: p.id, pos: p.pos, player: p }; for (const k of ['rush', 'tgt', 'rz20', 'rsucc']) { assert.equal(cols[k].sortValue(r), null, k); assert.equal(drawn(cols[k].render(r)).textContent, 'Not in this copy', k); }
}));

// ---------- Top-12 Weeks ----------
test('Top-12 Weeks: quarterbacks only, a share of the games he played, ties at 12th in, and no game before a missed week or after the regular season', () => {
  const f = (list) => list.map((x, i) => ({ week: i + 1, points: x === null ? null : x === 0 ? 0 : 50 - x, place: x === null || x === 0 ? null : x })), qb = (list, more = {}) => ({ id: 'x', pos: 'QB', finishes: f(list), ...more }), ix = { season: 2026, regularThrough: 8 };
  assert.deepEqual(topTwelveWeeks(qb([1, 12, 12, 13, null, 0, 30, null, 1]), ix), { top: 3, games: 6, share: 50, few: false, small: true }, 'Week 9 is past the end, a missed week isn’t a game, and a 0.0 is one'); assert.equal(topTwelveWeeks(qb([1, 1, 1, 1, 1, 1, 13]), ix).few, false);
  assert.equal(topTwelveWeeks(qb([null, null]), ix), null, 'no game is no share, not 0%'); assert.equal(topTwelveWeeks(undefined, ix), null); for (const pos of POS.slice(1)) assert.equal(topTwelveWeeks(qb([1, 1], { pos }), ix), null, pos); assert.equal(TOP_TWELVE, 12);
});
test('Top-12 Weeks in 2026, against figures worked out apart', () => {
  const by = (name) => { const list = index.players.filter((p) => p.pos === 'QB' && p.name === name); assert.equal(list.length, 1, name); return topTwelveWeeks(list[0], index); };
  for (const [name, share, games] of [['Brock Purdy', 83, 12], ['Josh Allen', 69, 13], ['Kirk Cousins', 50, 14], ['J.J. McCarthy', 0, 9]]) { const t = by(name); assert.deepEqual([Math.round(t.share), t.games], [share, games], name); near(t.share, (100 * t.top) / t.games, 1e-9); }
  assert.ok(index.players.filter((p) => p.pos !== 'QB').every((p) => topTwelveWeeks(p, index) === null));
});
test('Top-12 Weeks is a figure beside Boom to bust: still four categories, no fifth, and never called QB1', () => onPage(() => {
  assert.deepEqual(FOUR.map(([, name]) => name), ['Boom', 'Startable only', 'Below starter level', 'Bust']); assert.equal(SPLITS.length, 4); assert.ok(!SPLITS.includes('t12'));
  const cols = formColumns({ index }, 'QB'), p = index.byId.get('10700'), r = (x) => ({ id: x.id, pos: x.pos, player: x }), text = (x) => drawn(cols.t12.render(r(x))).textContent; assert.equal(Object.values(scoringSplit(p, index).count).reduce((a, b) => a + b, 0), 14, 'the four are still every game');
  assert.match(text(p), /^50% 7 of 14$/); assert.match(text(index.byId.get('16161')), /^–For quarterbacks only$/); assert.equal(cols.t12.sortValue(r(index.byId.get('16161'))), null); assert.equal(cols.t12.label, 'Top-12 %'); assert.equal(cols.nt12.label, 'Top-12 weeks', 'a total is weeks and a share has its sign'); assert.equal(drawn(cols.nt12.render(r(p))).textContent, '7 of 14'); assert.equal(cols.nt12.sortValue(r(p)), 7);
  const four = PRESETS.Performance.groups(2026, 'Week 16', { regular: '', latest: '', amounts: '' }).find(([k]) => k === 'four'); assert.deepEqual(four[3], SPLITS, 'and it doesn’t stand under their heading');
  for (const f of ['performance_view.js', 'contracts_table.js', 'roster_presets.js']) assert.doesNotMatch(readFile(`${APP}/src/components/front_office/${f}`), /\bQB1\b/, f);
}));

// ---------- the matchup rank ----------
test('the adjusted rank by hand: each game against what that opponent scored in its other games', () => {
  // four teams, three weeks, one position. What a team gave up is what the other one scored. AAA 10, 20, 30 to BBB, CCC, DDD; and so on
  const games = [[1, 'AAA', 'BBB'], [1, 'CCC', 'DDD'], [2, 'AAA', 'CCC'], [2, 'BBB', 'DDD'], [3, 'AAA', 'DDD'], [3, 'BBB', 'CCC']], gave = { AAA: [10, 20, 30], BBB: [12, 6, 24], CCC: [18, 8, 16], DDD: [22, 14, 4] };
  const made = { season: 2026, groups: ['QB'], seasons: { 2026: { through: 3, games, allowed: Object.fromEntries(Object.entries(gave).map(([t, l]) => [t, l.map((v) => [1, v])])) } } }, r = adjustedBefore(made, { season: 2026 }, 4);
  // BBB scored 10, 14, 16; CCC 22, 20, 24; DDD 18, 6, 30; AAA 12, 8, 4. AAA: 10 − 15, 20 − 23, 30 − 12 = 10 in all
  near(r.teams.AAA.QB.by, 10 / 3, 1e-9); near(r.teams.BBB.QB.by, ((12 - 6) + (6 - 24) + (24 - 21)) / 3, 1e-9); near(r.teams.CCC.QB.by, ((18 - 18) + (8 - 8) + (16 - 12)) / 3, 1e-9); near(r.teams.DDD.QB.by, ((22 - 22) + (14 - 13) + (4 - 10)) / 3, 1e-9);
  assert.deepEqual(['AAA', 'BBB', 'CCC', 'DDD'].map((t) => [r.teams[t].QB.rank, r.teams[t].QB.of, r.teams[t].QB.games]), [[1, 4, 3], [4, 4, 3], [2, 4, 3], [3, 4, 3]]);
  const early = adjustedBefore(made, { season: 2026 }, 3); assert.deepEqual([early.from, early.to], [1, 2]); near(early.teams.AAA.QB.by, ((10 - 14) + (20 - 22)) / 2, 1e-9, 'nothing from Week 3 is in it');
  assert.equal(adjustedBefore(made, { season: 2026 }, 2).teams.AAA.QB, undefined, 'after one week nobody has another game to compare with, which isn’t a 0'); for (const [b, s, w] of [[made, 2026, 1], [made, 2026, 5], [made, 2025, 3], [null, 2026, 3]]) assert.equal(adjustedBefore(b, { season: s }, w), null);
});
test('the adjusted rank for 2026, Weeks 1–15, against a program kept apart from this one (run again December 31, once every scorer had his box score); the plain rank is its own figure', () => {
  const adjusted = adjustedBefore(book, index, 16), plain = allowedBefore(book, index, 16);
  // [position, team, above or below what its opponents usually score, adjusted rank, plain rank]
  for (const [pos, team, by, rank, raw] of [['QB', 'IND', 0.7, 17, 19], ['QB', 'MIN', -11.3, 32, 32], ['QB', 'DAL', 6.2, 2, 3], ['QB', 'CIN', 2.4, 10, 16], ['QB', 'SEA', -8.3, 31, 30], ['RB', 'DEN', -0.5, 19, 11], ['WR', 'BUF', 2.3, 10, null], ['PN', 'KC', 1.2, 9, null]]) {
    const a = adjusted.teams[team][pos]; near(a.by, by, 0.051, `${pos} ${team}`); assert.deepEqual([a.rank, a.of, a.games], [rank, 32, 14], `${pos} ${team}`); if (raw !== null) assert.equal(plain.teams[team][pos].rank, raw, `${pos} ${team}`);
  }
});
test('every matchup chip says its place in words, and the color is only its fifth of the league', () => onPage(() => {
  const all = Array.from({ length: 32 }, (_, i) => ({ rank: i + 1, of: 32, perGame: 10 })), fifths = all.map((a) => { const node = Chip(a, 'why'), f = /is-f(\d)/.exec(node.className || node.attrs.class)[1]; assert.equal(drawn(node).textContent, givesUp(a)); assert.match(givesUp(a), /(most|fewest)$/); return `${f} ${givesWords(a)}`; });
  assert.deepEqual([...new Set(fifths)], ['5 Allows a lot', '4 Above average', '3 Average', '2 Below average', '1 Allows little']); assert.deepEqual([givesUp(all[0]), givesUp(all[1]), givesUp(all[30]), givesUp(all[31])], ['the most', '2nd most', '2nd fewest', 'the fewest']);
}));
test('matchup chips: words on their color are at least 4.5:1 in light, dark and high contrast, by class or by the device’s setting', async () => {
  const css = await playerTokenCss(), lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const themes = Object.fromEntries([['light', /^:root \{ (--ups-matchup-.*?) \}$/m], ['dark', /^\.ups-theme-dark \{ (--ups-matchup-.*?) \}$/m], ['device', /^@media \(prefers-color-scheme: dark\) \{ :root:not\(\[class\*="ups-theme-"\]\) \{ (--ups-matchup-.*?) \} \}$/m], ['hc', /^\.ups-theme-hc \{ (--ups-matchup-.*?) \}$/m]].map(([t, re]) => [t, Object.fromEntries([...re.exec(css)[1].matchAll(/--ups-matchup-([\w-]+): (#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]))]));
  for (const [t, c] of Object.entries(themes)) { assert.equal(Object.keys(c).length, 8, t); for (const f of ['f5', 'f4', 'f2', 'f1']) { const r = ratio(c[`${f}-fg`], c[`${f}-bg`]); assert.ok(r >= 4.5, `${t} ${f} is ${r.toFixed(2)}:1`); } } assert.deepEqual(themes.device, themes.dark);
  const office = readFile(`${APP}/src/components/front_office/office.css`); for (const f of ['f5', 'f4', 'f2', 'f1']) assert.ok(office.includes(`.mx-chip.is-${f} { background:var(--ups-matchup-${f}-bg); color:var(--ups-matchup-${f}-fg); }`), f); assert.doesNotMatch(office, /\.mx-chip\.is-f3 \{[^}]*(background|color):/, 'the middle fifth has no color');
});

// ---------- the views an owner keeps ----------
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };   // the table watches its own width
describe('an owner’s own views', () => {   // a group of its own, so its hooks reach no other file's tests
  const A = '0008', B = '0002', TAKEN = [...VIEWS, 'Upcoming Schedule', ...Object.keys(RENAMED)], clear = () => { for (const k of store.keys()) store.remove(k); }; let who = A;
  const view = (columns, more = {}) => ({ columns, sort: null, pos: 'all', ...more }), kept = () => Object.fromEntries(store.keys().sort().map((k) => [k, store.get(k)]));
  beforeEach(() => { clear(); who = A; setWhose(() => who); }); afterEach(() => { setWhose(null); clear(); });

  test('Save as New keeps the columns in order, the sort and the position, for the one who saved it', () => {
    assert.equal(saveNew('roster', '  Cut list ', view(['cut', 'y0', 'ppg'], { sort: { key: 'cut', dir: 'asc' }, pos: 'WR' }), TAKEN), ''); assert.deepEqual(ownViews('roster'), { 'Cut list': { columns: ['cut', 'y0', 'ppg'], sort: { key: 'cut', dir: 'asc' }, pos: 'WR', how: null } });
    saveNew('roster', 'Everyone', view(['ppg']), TAKEN); assert.deepEqual(ownViews('roster').Everyone, { columns: ['ppg'], sort: null, pos: null, how: null }, 'all positions is no position of its own'); assert.deepEqual(Object.keys(ownViews('roster')), ['Cut list', 'Everyone']); assert.deepEqual(ownViews('league'), {}, 'the other table has its own');
    useView('roster', 'Cut list'); assert.equal(currentView('roster'), 'Cut list'); who = B; assert.deepEqual(ownViews('roster'), {}); assert.equal(currentView('roster'), ''); who = ''; assert.deepEqual(ownViews('roster'), {});
  });
  test('Save as New never replaces a view: not an owner’s own, not a UPS one, not a name a UPS view used to have', () => {
    saveNew('roster', 'Cut list', view(['cut']), TAKEN); const before = kept(); for (const [name, why] of [['Cut list', /already have/], [' Cut list ', /already have/], ['', /Type a name/], ['   ', /Type a name/], ['x'.repeat(NAME_MOST + 1), /24 letters/], ...TAKEN.map((n) => [n, /UPS view/])]) { assert.match(newNameTrouble('roster', name, TAKEN), why, name); assert.match(saveNew('roster', name, view(['y0']), TAKEN), why, name); }
    assert.deepEqual(kept(), before, 'nothing was written'); assert.equal(newNameTrouble('roster', 'x'.repeat(NAME_MOST), TAKEN), '');
  });
  test('Update changes only a view its owner made, and says when it did nothing', () => {
    saveNew('roster', 'Cut list', view(['cut']), TAKEN); saveNew('roster', 'Other', view(['age']), TAKEN); const before = kept(); for (const name of [...TAKEN, 'Nobody’s', 'constructor']) assert.equal(updateOwn('roster', name, view(['y0'])), false, name); assert.equal(updateOwn('league', 'Cut list', view(['y0'])), false); assert.deepEqual(kept(), before);
    assert.equal(updateOwn('roster', 'Cut list', view(['cut', 'cnet'], { pos: 'RB' })), true); assert.deepEqual(ownViews('roster')['Cut list'], { columns: ['cut', 'cnet'], sort: null, pos: 'RB', how: null }); assert.deepEqual(ownViews('roster').Other.columns, ['age']); assert.deepEqual(Object.keys(ownViews('roster')), ['Cut list', 'Other'], 'it keeps its place');
    who = B; assert.equal(updateOwn('roster', 'Cut list', view(['y0'])), false); who = A; assert.equal(removeOwn('roster', 'Cut list'), true); assert.equal(removeOwn('roster', 'Cut list'), false); assert.deepEqual(Object.keys(ownViews('roster')), ['Other']);
  });
  test('Restore Default has something to go back to: no save, update or delete ever reaches a UPS view', () => {
    const was = JSON.stringify(PRESETS), columns = PRESETS.Performance.columns.map(([k]) => k); saveNew('roster', 'Mine', view(columns), TAKEN); updateOwn('roster', 'Mine', view(['y0'])); updateOwn('roster', 'Performance', view(['y0'])); removeOwn('roster', 'Performance');
    assert.equal(JSON.stringify(PRESETS), was); assert.ok(Object.isFrozen(PRESETS)); assert.ok(VIEWS.every((v) => !Object.hasOwn(ownViews('roster'), v)));
  });
  test('a view saved in an older shape still opens: a bare list of columns, old names for one statistic, and nonsense left out', () => {
    store.set(`office.sets.roster.by.${A}`, { Old: ['av', 'rcar', 'qrun', 'end', 'yl', 'st0', 'st3', 'key', 'name', 7], New: { v: 2, columns: ['ctgt', 'st27'], sort: { key: 'rypc', dir: 'up' }, pos: 5 }, Empty: ['av'], Bad: 'x', None: null });
    assert.deepEqual(ownViews('roster'), { Old: { columns: ['rush', 'len', '*'], sort: null, pos: null, how: null }, New: { columns: ['tgt', 'st27'], sort: { key: 'ypr', dir: 'desc' }, pos: null, how: null } }); assert.deepEqual([columnsNow(null), columnsNow(['cshr', 'ccat', 'tshare'])], [[], ['tshare', 'catchp']]);
    store.set(`office.sets.roster.by.${A}`, ['not', 'views']); assert.deepEqual(ownViews('roster'), {}); assert.equal(saveNew('roster', 'One', view(['y0']), TAKEN), ''); assert.deepEqual(Object.keys(ownViews('roster')), ['One']);
  });
  test('columns changed before views were saved by name become views of the owner’s own, once, and the UPS views are left alone', () => {
    store.set('office.layout.roster', { 'Contracts & Cuts': ['y0', 'end', 'cut'], Performance: ['ppg', 'st1', 'st2'], Overview: ['av'] }); store.set('office.set.roster', 'x'); useView('roster', 'Performance');
    assert.deepEqual(carryOver('roster', 'Overview'), ['My contracts', 'My performance'], 'one with no column left makes nothing'); assert.deepEqual(ownViews('roster'), { 'My contracts': { columns: ['y0', 'len', 'cut'], sort: null, pos: null, how: null }, 'My performance': { columns: ['ppg', '*'], sort: null, pos: null, how: null } });
    assert.equal(currentView('roster'), 'My performance', 'the table still looks the way he left it'); const after = kept(); assert.deepEqual(carryOver('roster', 'Overview'), []); assert.deepEqual(kept(), after, 'once'); assert.ok(Object.keys(ownViews('roster')).every((n) => n.length <= NAME_MOST && !TAKEN.includes(n)));
  });
  test('the note about carried-over columns goes away when the owner says so', () => {
    store.set('office.layout.roster', { Performance: ['ppg', 'age'] }); onPage(() => { const S = readPinnedProjection(APP), page = () => drawn(ContractsTable(openDesk(S, officeTeam(S, A)), 'roster')); const first = page(); assert.match(read(first), /Your changed columns are now views/); const b = buttons(first, /^Got it$/)[0]; b.heard.click({ currentTarget: b }); assert.doesNotMatch(read(page()), /Your changed columns are now views/); });
  });
  test('the note comes back after a reload until it has been read', () => {
    store.set('office.layout.roster', { Performance: ['ppg', 'age'] }); carryOver('roster', 'Overview'); assert.deepEqual(carriedNames('roster'), ['My performance']); carryOver('roster', 'Overview'); assert.deepEqual(carriedNames('roster'), ['My performance']); seenCarried('roster'); assert.deepEqual(carriedNames('roster'), []);
  });
  test('a view named “(mine)” gets a plain name once, keeps its place and its columns, and stays on', () => {
    saveNew('roster', 'First', view(['age']), TAKEN); saveNew('roster', 'Performance (mine)', view(['ppg']), TAKEN); saveNew('roster', 'My performance', view(['y0']), TAKEN); useView('roster', 'Performance (mine)'); carryOver('roster', 'Overview');
    assert.deepEqual(Object.keys(ownViews('roster')), ['First', 'My performance 2', 'My performance']); assert.deepEqual(ownViews('roster')['My performance 2'].columns, ['ppg']); assert.equal(currentView('roster'), 'My performance 2'); const after = kept(); carryOver('roster', 'Overview'); assert.deepEqual(kept(), after);
  });
  test('the oldest shape, one list for whichever view was on, goes to that view, or to the first one', () => {
    store.set('office.columns.roster', ['name', 'y0', 'age']); assert.deepEqual(carryOver('roster', 'Overview'), ['My overview']); assert.deepEqual(ownViews('roster')['My overview'].columns, ['y0', 'age']); assert.deepEqual(store.get('office.columns.roster'), ['name', 'y0', 'age'], 'what the browser kept stays, for the next owner who signs in here');
    store.set('office.columns.league', ['own', 'y0']); useView('league', 'Off-season'); assert.deepEqual(carryOver('league', 'Usual'), ['My off-season']); assert.equal(currentView('league'), 'My off-season');
  });
  test('carrying over never takes a name that is in use, and waits until it is known whose they are', () => {
    saveNew('roster', 'My performance', view(['age']), TAKEN); store.set('office.layout.roster', { Performance: ['ppg'] }); who = ''; const before = kept(); assert.deepEqual(carryOver('roster', 'Overview'), []); assert.deepEqual(kept(), before, 'nobody signed in, so nothing moves'); who = A;
    assert.deepEqual(carryOver('roster', 'Overview'), ['My performance 2']); assert.deepEqual([ownViews('roster')['My performance'].columns, ownViews('roster')['My performance 2'].columns], [['age'], ['ppg']]);
    // the same columns again make no second copy
    store.set('office.layout.roster', { Performance: ['ppg'] }); assert.deepEqual(carryOver('roster', 'Overview').length, 0);
  });
  test('carrying over leaves a view the owner saved the way it was saved', () => {
    saveNew('roster', 'Cut list', view(['cut', 'y0']), TAKEN); useView('roster', 'Cut list'); store.set('office.columns.roster', ['age']); carryOver('roster', 'Overview'); assert.deepEqual(ownViews('roster')['Cut list'].columns, ['cut', 'y0']);
  });
  test('a view made from Performance keeps which statistics it was showing, and a name or a position that can’t be right is turned away', () => {
    saveNew('roster', 'Bust watch', view(['stw', '*', 'con'], { how: 'split' }), TAKEN); saveNew('roster', 'Passers', view(['ppg', 'vol', '*'], { how: 'one', pos: 'QB' }), TAKEN); assert.equal(ownViews('roster').Passers.how, 'one', 'the table on show today'); saveNew('roster', 'Plain', view(['ppg', 'y0'], { how: 'split' }), TAKEN); assert.deepEqual([ownViews('roster')['Bust watch'].how, ownViews('roster').Plain.how], ['split', null], 'only where * stands for something');
    updateOwn('roster', 'Bust watch', view(['*'], { how: 'plays' })); assert.equal(ownViews('roster')['Bust watch'].how, 'plays');
    for (const name of ['performance', 'BUST WATCH', 'constructor', 'toString', '__proto__']) assert.notEqual(saveNew('roster', name, view(['y0']), TAKEN), '', name);
    store.set(`office.sets.roster.by.${A}`, JSON.parse('{"constructor":["y0"],"Fine":{"columns":["y0"],"pos":"ZZ","how":"x"}}')); assert.deepEqual(ownViews('roster'), { Fine: { columns: ['y0'], sort: null, pos: null, how: null } });
  });
  test('two owners in one browser: neither loses the columns the browser kept, and one owner’s own never become the other’s', () => {
    store.set('office.layout.roster', { Performance: ['ppg', 'age'] }); assert.deepEqual(carryOver('roster', 'Overview'), ['My performance']); who = B; assert.deepEqual(carryOver('roster', 'Overview'), ['My performance']);
    clear(); keepApart(true); who = B; store.set('office.layout.roster', { Performance: ['ppg'] }); store.set(`office.layout.roster.by.${A}`, { Performance: ['ppg'] }); assert.deepEqual(carryOver('roster', 'Overview'), [], 'those are the other owner’s'); who = A; assert.deepEqual(carryOver('roster', 'Overview'), ['My performance']); keepApart(false);
  });
  test('a new name in Settings follows the same rules as a new view, so a view can’t vanish or have a twin', () => {
    saveNew('roster', 'My cut', view(['cut']), TAKEN); saveNew('roster', 'Split', view(['y0']), TAKEN); const mine_ = { from: 'roster', name: 'My cut' };
    for (const bad of ['constructor', 'toString', '__proto__', 'performance', 'SPLIT', ' split ']) assert.notEqual(nameTrouble(A, mine_, bad, TAKEN), '', bad); for (const fine of ['My cut', 'MY CUT', 'Cuts']) assert.equal(nameTrouble(A, mine_, fine, TAKEN), '', fine);
  });
  test('Settings can’t give a view the name of any UPS view either', () => {
    assert.match(readFile(`${APP}/src/components/settings/settings.js`), /TAKEN = Object\.freeze\(\{ statistics: \[\], \.\.\.UPS_NAMES \}\)/, 'one list, the tables’ own'); assert.match(readFile(`${APP}/src/components/front_office/contracts_table.js`), /taken = UPS_NAMES\[kind\]/);
    for (const n of [...Object.keys(PRESETS), ...Object.keys(RENAMED)]) { assert.ok(UPS_NAMES.roster.includes(n), n); assert.notEqual(nameTrouble('0001', { from: 'roster', name: 'Mine', page: '' }, n.toUpperCase(), UPS_NAMES.roster), '', n); } for (const n of [...Object.keys(LEAGUE_VIEWS), ...Object.keys(PRESETS)]) assert.ok(UPS_NAMES.league.includes(n) || n === 'Upcoming Schedule', n);
  });
});
