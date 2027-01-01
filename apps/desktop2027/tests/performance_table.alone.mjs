// The one Performance table (approved December 30, 2026): the same six columns at every position, then each position's own list. Every amount is added up here straight from the
// saved box scores, plays and MFL scores, never by the page's code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics, statisticsModule } from '../scripts/lib/statistics_snapshot.mjs';

// Only a private build has the saved statistics, so they are put in place for this file alone before the page's code is read
const book = readStatistics(APP), source = statisticsModule(book); registerHooks({ load: (url, c, next) => (url.endsWith('/data/statistics_book.js') ? { format: 'module', shortCircuit: true, source } : next(url, c)) });
const { onPage, drawn } = await import('./lib/planner_page.mjs');
const { playerIndex } = await import('../src/data/player_index.js');
const { ONE, VOLUME, volumeOf } = await import('../src/data/football_stats.js');
const { COUNTS, FIGURES, figureOf } = await import('../src/data/efficiency.js');
const { doesKeys, formColumns } = await import('../src/components/front_office/performance_view.js');
const { CATEGORIES, EVERY, PRESETS } = await import('../src/components/front_office/roster_presets.js');

const S = readPinnedProjection(APP), index = playerIndex(S), near = (a, b, why = '') => assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-9, `${why}: ${a} is not ${b}`);
const lines = new Map(book.seasons[index.season].players.map(([n, w]) => [String(n), w])), acts = new Map(book.efficiency.players.map(([n, w]) => [String(n), w]));
const WORK = { QB: ['pass_att', 'rush_att'], RB: ['rush_att', 'targets'], WR: ['rush_att', 'targets'], TE: ['rush_att', 'targets'], PK: ['fg_att', 'xp_att'], PN: ['punts'], DL: ['def_tackles_total'], LB: ['def_tackles_total'], DB: ['def_tackles_total'] };
/** His chances in one week, or null when he scored that week and there is no box score for it. */
const work = (p, w) => { const line = lines.get(p.id)?.find((x) => x[0] === w), f = book.fields[p.pos]; if (!line) return p.allWeeks[w - 1] === 0 ? 0 : null; return WORK[p.pos].reduce((a, k) => a + (line[f.indexOf(k) + 2] ?? 0), 0); };
const scored = (p, to) => p.allWeeks.slice(0, to).map((v, i) => (typeof v === 'number' ? i + 1 : null)).filter(Boolean), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const row = (p) => ({ id: p.id, pos: p.pos, name: p.name, team: p.team, player: p }), columns = (pos = 'all', inside = false) => onPage(() => formColumns({ index }, pos, false, false, false, inside));

test('seven shared columns, then a position’s own: the approved lists, nothing twice, never more than eight, and no snaps', () => {
  assert.deepEqual(PRESETS.Performance.columns.map(([k]) => k), ['ppg', 'gms', 'avl', 'stw', 'l4', 'vol', 'volt', '*']);
  assert.deepEqual(ONE, { QB: ['xfp', 'passatt', 'rush', 'qepa', 'qcpoe', 'rz5'], RB: ['xfp', 'rush', 'tgt', 'rshare', 'tshare', 'ropp', 'rz5'], WR: ['xfp', 'tgt', 'rec', 'tshare', 'ypt', 'cepa', 'ez'], TE: ['xfp', 'tgt', 'rec', 'tshare', 'ypt', 'cepa', 'ez'], DL: ['qbh', 'sack', 'tfl', 'solo'], LB: ['solo', 'ast', 'tfl', 'sack'], DB: ['solo', 'ast', 'pd', 'inti'], IDP: ['solo', 'ast', 'sack', 'tfl'], PK: ['fgu45', 'fg4559', 'fg60', 'fgp'], PN: ['pavg', 'in20', 'in10', 'in5', 'in20p'] });
  const all = CATEGORIES.flatMap(([, k]) => k); for (const [pos, own] of Object.entries(ONE)) { assert.deepEqual(doesKeys(pos, 'one'), own); assert.ok(own.length <= 8); assert.equal(new Set(own).size, own.length); for (const k of own) { assert.ok(EVERY.includes(k), k); assert.equal(all.filter((x) => x === k).length, 1, k); } }
  assert.deepEqual([doesKeys('all', 'one'), doesKeys('OFF', 'one')], [[], []]);
});
test('Volume a game for every NFL player: his chances over the same games as PPG, and his place among those with enough games', () => {
  const c = columns(), by = {}; let n = 0, off = 0;
  for (const p of index.players) { if (!WORK[p.pos]) continue; const weeks = scored(p, index.regularThrough), each = weeks.map((w) => work(p, w)).filter((v) => v !== null), got = c.vol.sortValue(row(p));
    if (weeks.length < index.ppgMinimum) { assert.equal(got, null, `${p.name} has too few games to be put in order`); continue; } if (!each.length || !lines.has(p.id)) continue;
    if (Math.abs(got - mean(each)) > 1e-9) { off += 1; continue; } n += 1; (by[p.pos] ??= []).push([got, p]); }
  assert.ok(n > 1000, `${n} players`); assert.equal(off, 0, 'every one the same as the count made here');
  onPage(() => { for (const [pos, list] of Object.entries(by)) for (const [v, p] of list.slice(0, 12)) assert.match(drawn(c.vol.render(row(p))).textContent, new RegExp(` ${pos}${1 + list.filter(([x]) => x > v + 1e-9).length}$`), p.name); });
});
test('Volume, last 4: the last four weeks PPG covers against every week before, with two games and three, and a game without statistics left out', () => {
  const c = columns(); let n = 0, few = 0;
  for (const p of index.players) { if (!WORK[p.pos] || !lines.has(p.id)) continue; const side = (a, b) => scored(p, b).filter((w) => w >= a).map((w) => work(p, w)).filter((v) => v !== null), late = side(11, 14), early = side(1, 10), got = c.volt.sortValue(row(p));
    if (late.length < 2 || early.length < 3) { few += 1; assert.equal(got, null, p.name); continue; } n += 1; near(got, mean(late) - mean(early), p.name); }
  assert.ok(n > 800 && few > 50, `${n} and ${few}`); assert.equal(c.volt.sub, 'Wks 11–14 vs. 1–10');
  const back = index.players.find((p) => p.name === 'Bijan Robinson'); onPage(() => assert.equal(drawn(columns('RB').volt.render(row(back))).textContent.replace(/\s+/g, ' ').trim(), '22.3 −0.7 3 vs. 10 games'));
});
test('Volume, last 4, with scores a week ahead of the saved statistics: the four weeks end where both stand, and the heading says which weeks', () => {
  const short = { ...book, seasons: { ...book.seasons } }, before = columns(); assert.ok(short.seasons[index.season].through >= index.regularThrough); assert.equal(before.volt.sub, 'Wks 11–14 vs. 1–10');
  const early = { ...index, regularThrough: 4, through: 4 }; assert.equal(onPage(() => formColumns({ index: early }, 'all')).volt.sub, 'from Week 5');
});
test('one position can be put in order by volume; several keep their positions apart; tackles are called a result', () => {
  assert.equal(columns('RB').vol.sortable, true); assert.equal(columns().vol.sortable, false); assert.equal(columns('IDP').vol.sortable, false); assert.equal(columns('all', true).vol.sortable, true, 'inside each position');
  assert.deepEqual([columns('RB').vol.label, columns('WR').vol.label, columns('all').vol.label], ['Opportunities', 'Opportunities', 'Volume']); for (const pos of ['DL', 'LB', 'DB']) assert.match(columns(pos).vol.sub, /tackles, a result/);
  for (const v of Object.values(VOLUME)) assert.doesNotMatch(`${v.name} ${v.words}`, /touch/i); assert.equal(volumeOf('RB')({ rush_att: 3 }), null, 'half a sum isn’t the sum'); assert.equal(volumeOf('PN')({ punts: 0 }), 0);
});
test('field goals by distance: every try is in one of three steps and adds up to the box score; none tried isn’t a zero for sixty yards', () => {
  const c = columns('PK'), text = (k, p) => onPage(() => drawn(c[k].render(row(p))).textContent); let n = 0;
  for (const p of index.players.filter((x) => x.pos === 'PK' && lines.has(x.id))) { const f = book.fields.PK, sum = (k) => lines.get(p.id).filter((w) => w[0] <= index.regularThrough).reduce((a, w) => a + (w[f.indexOf(k) + 2] ?? 0), 0), cells = ['fgu45', 'fg4559', 'fg60'].map((k) => text(k, p)); if (cells[0] === 'No data' || cells[0] === 'No games') continue;
    const pair = cells.map((t) => (t === 'None tried' ? [0, 0] : t.split(' of ').map(Number))); assert.equal(pair.reduce((a, [, x]) => a + x, 0), sum('fg_att'), p.name); assert.equal(pair.reduce((a, [x]) => a + x, 0), sum('fg_made'), p.name); for (const [m, t] of pair) assert.ok(m <= t); n += 1; }
  assert.ok(n >= 32, `${n} kickers`); assert.equal(COUNTS.fg60.pos.length, 1);
});
test('end-zone targets and EPA per opportunity, straight from the saved plays', () => {
  const c = columns('RB'), w = columns('WR'), f = book.efficiency.fields; let n = 0;
  const add = (p, k) => (acts.get(p.id) ?? []).filter((x) => x[0] <= index.regularThrough).reduce((a, x) => a + x[f[p.pos].indexOf(k) + 1], 0);
  for (const p of index.players.filter((x) => ['RB', 'WR'].includes(x.pos) && acts.has(x.id) && lines.has(x.id))) { const weeks = scored(p, index.regularThrough), got = (p.pos === 'RB' ? c : w).ez.sortValue(row(p)); if (got === null) continue; const each = weeks.filter((x) => work(p, x) !== null).length; near(got, add(p, 'end_zone') / each, p.name); assert.ok(add(p, 'end_zone') <= add(p, 'looks')); n += 1; }
  assert.ok(n > 200, `${n}`); assert.deepEqual(figureOf('ropp', 'RB', { runs: 80, good_runs: 1, run_epa: 4, looks: 20, look_epa: 6 }, {}, { least: 98 }), { value: 0.1, count: 100, enough: true }); assert.deepEqual(figureOf('ropp', 'RB', { runs: 80, run_epa: 4, looks: 17, look_epa: 6 }, {}, { least: 98 }), { value: null, count: 97, enough: false }); assert.equal(figureOf('ropp', 'RB', { runs: 120, good_runs: 60 }, {}, { least: 98 }), null, 'a copy without a back’s targets has no figure'); assert.deepEqual(FIGURES.ropp.pos, ['RB']);
});
test('in a table of every position, a tight end’s missing rate names the least a tight end needs, not a receiver’s', () => {
  const c = onPage(() => ONE.TE && formColumns({ index }, 'all', false, false, false, false)), te = index.players.find((p) => p.pos === 'TE' && onPage(() => /of 35/.test(drawn(c.ypt?.render(row(p)) ?? c.tepa.render(row(p))).textContent)));
  assert.ok(te, 'a tight end under the least says 35'); for (const p of index.players.filter((x) => x.pos === 'TE')) for (const k of ['ypt', 'cepa', 'tepa'].filter((x) => c[x])) assert.doesNotMatch(onPage(() => drawn(c[k].render(row(p))).textContent), /of 49/, p.name);
});
test('an earlier week’s table says so over every season figure, the totals and the volume too', async () => {
  globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
  const { Piece } = await import('./lib/planner_page.mjs'), { officeTeam } = await import('../src/data/cap_team.js'), { openDesk } = await import('../src/components/front_office/desk.js'), { ContractsTable } = await import('../src/components/front_office/contracts_table.js'), { useView } = await import('../src/data/office_views.js');
  Piece.prototype.prepend ??= function (...c) { this.children.unshift(...c); };
  const of = 'Matchups & Projections', keys = ['gm', 'ppg', 'gms', 'vol', 'ez', 'nstw', 'nboom', 'nbust', 'stw'];
  onPage(() => { useView('roster', of); const d = openDesk(S, officeTeam(S, '0005')); drawn(ContractsTable(d, 'roster')); Object.assign(d.view.tables.roster, { pos: 'RB', week: 5, temp: { of, columns: keys } });
    const heads = drawn(ContractsTable(d, 'roster')).all((x) => x.tagName === 'TR')[1].children.map((x) => x.textContent); assert.equal(heads.filter((x) => /before Week 5/.test(x)).length, 8, heads.join(' | ')); assert.ok(!heads.some((x) => /season/.test(x)), heads.join(' | ')); });
});
