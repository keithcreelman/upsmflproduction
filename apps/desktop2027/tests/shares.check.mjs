// A player's part of his NFL team's chances. The rules and the seven checked values are the reporting register's (December 30, 2026). Expected answers are worked out by hand from made-up
// weeks, given by that register, or counted here straight from the saved copy and apart from the app's own code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP, walk } from './lib/files.mjs';
import { withChances } from './lib/chances.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { playerIndex } from '../src/data/player_index.js';
import { boxTotals, boxesFromSums, pastIndex, statColumns, statReader } from '../src/data/statistics_model.js';
import { USE } from '../src/data/statistics_columns.js';
import { STATS } from '../src/data/football_stats.js';
import { usageOf, recentWeeks } from '../src/data/market_facts.js';
import { savedBox, savedChances, savedPool, seasonLine } from '../src/data/profile_saved.js';
import { sumBoxes, viewColumns } from '../src/data/player_stats.js';

const book = readStatistics(APP), index = playerIndex(readPinnedProjection(APP)), chances = book.team_chances, THROUGH = 14, OFFENSE = ['QB', 'RB', 'WR', 'TE'], near = (a, b, why) => assert.ok(a === null || b === null ? a === b : Math.abs(a - b) < 1e-9, `${why}: ${a} is not ${b}`);
const FIELDS = ['targets', 'team_targets', 'rush_att'], made = (weeks, more) => withChances({ season: 2026, groups: ['WR'], fields: { WR: FIELDS }, seasons: { 2026: { regular: 5, through: 5, players: [[1, weeks]] }, 2025: { regular: 3, players: [] } } }, more);
const league = (weeks) => ({ season: 2026, byId: new Map([['1', { id: '1', pos: 'WR', weeks }]]) }), of = (b, weeks, from = 1, to = 5) => boxTotals(b, league(weeks), from, to).byId.get('1'), each = (team, w) => [team === 'AAA' ? 30 : 10 * w, 20, 200, 25, 3];

test('sum over sum, never an average of weekly percentages', () => {
  const b = of(made([[1, 'AAA', 6, 30, 0], [2, 'BBB', 10, 20, 0]], { each }), [9, 9, null, null, null]); assert.deepEqual(b.chances.targets, { his: 16, team: 50, share: 32 }); assert.equal(b.totals.share_targets, 32, 'not 35, which is 20 and 50 averaged');
});
test('a game he played and had none in still counts his team’s chances; a game he missed doesn’t', () => {
  const lines = [[1, 'AAA', 9, 30, 0], [4, 'AAA', 6, 30, 0]], b = of(made(lines, { each, on: { 1: [[2, 'AAA']] } }), [9, 0, null, 9, null]); assert.deepEqual(b.chances.targets, { his: 15, team: 90, share: (100 * 15) / 90 }, 'three games, not two, and not four');
});
test('his team is looked up week by week, and one nobody can settle is never guessed', () => {
  const lines = [[1, 'AAA', 9, 30, 0], [4, 'BBB', 6, 40, 0]]; assert.deepEqual(of(made(lines, { each, on: { 1: [[2, 'BBB']] } }), [9, 0, null, 9, null]).chances.targets, { his: 15, team: 30 + 20 + 40, share: (100 * 15) / 90 });
  const lost = of(made(lines, { each }), [9, 0, null, 9, null]); assert.equal(lost.chances, null); assert.equal('share_targets' in lost.totals, false); assert.deepEqual([lost.games, lost.totals.targets], [3, 15], 'his own figures stand');
  assert.deepEqual(of(made(lines, { each }), [9, 0, null, 9, null], 3, 5).chances.targets, { his: 6, team: 40, share: 15 }, 'weeks without that game have a share');
});
test('statistics that are missing leave the week out of both sides, and a box score in a week MFL has no score for isn’t a game', () => {
  const lines = [[1, 'AAA', 9, 30, 0], [4, 'AAA', 6, 30, 0]]; assert.deepEqual(of(made(lines, { each }), [9, null, 12, 9, null]).chances.targets, { his: 15, team: 60, share: 25 }); assert.deepEqual(of(made(lines, { each }), [9, null, null, null, null]).chances.targets, { his: 9, team: 30, share: 30 });
  assert.equal(of(made(lines, { each: (t, w) => (w === 4 ? null : each(t, w)) }), [9, null, null, 9, null]).chances, null, 'his team’s own total isn’t on file'); const { team_chances, ...old } = made(lines, { each }); assert.equal(of(old, [9, null, null, 9, null]).chances, null, 'a copy without team totals has no shares: the one on his line isn’t used');
});
test('an earlier season: his own sums where a game had none, the saved ones where every game has a line, and nothing when his team isn’t settled', () => {
  const b = { season: 2026, groups: ['WR'], fields: { WR: FIELDS }, seasons: { 2026: { regular: 5, through: 5, players: [] }, 2025: { regular: 3, players: [[1, 0, 'AAA', [9, 5, 0], [2, 12, 60]], [2, 0, 'AAA', [9, 5], [2, 12, 60]], [3, 0, 'AAA', [9, 5, 0], [2, 12, 60]]] } } };
  const past = withChances(b, { past: { 2025: [[1, 3, 12, 0, 0, 0, 0, 90, 60, 600, 75, 9], [3]] } }), who = { season: 2025, byId: new Map(['1', '2', '3'].map((id, i) => [id, { id, pos: 'WR', weeks: [[9, 5, 0], [9, 5], [9, 5, 0]][i] }])) }, got = boxTotals(past, who, 1, 3).byId;
  assert.deepEqual(['1', '2', '3'].map((id) => got.get(id).chances?.targets ?? null), [{ his: 12, team: 90, share: (100 * 12) / 90 }, { his: 12, team: 60, share: 20 }, null]);
});
test('an answer that has only season sums gives no share, and a share is never added up over weeks', () => {
  const b = boxesFromSums([{ mfl_id: 1, games: 2, s: { targets: 12, team_targets: 60 } }], league([9, 5, 0]), 3).byId.get('1'); assert.deepEqual([b.totals, b.chances], [{ targets: 12 }, null]); assert.deepEqual(sumBoxes([{ targets: 3, share_targets: 20, team_targets: 9 }, { targets: 4, share_targets: 30 }]), { targets: 7 });
});

// ---------- the saved copy ----------
const box = boxTotals(book, index, 1, THROUGH), named = (n) => index.players.find((p) => p.name === n);
test('the register’s own checked values, 2026 Weeks 1 to 14', () => {
  for (const [name, key, want] of [['Reggie Virgil', 'targets', '5.4'], ['Omar Cooper Jr.', 'targets', '13.2'], ['Cam Skattebo', 'rush_att', '50.5'], ['CeeDee Lamb', 'targets', '32.7']]) assert.equal(box.byId.get(named(name).id).chances[key].share.toFixed(1), want, name);
  // each had a Week 1 with no line, and the box scores alone don't say which team he was on. The weekly rosters do (approved December 31, 2026), and the register had worked out what they would give.
  for (const [name, want] of [['Bam Knight', '17.5'], ['Ollie Gordon II', '53.7']]) assert.equal(box.byId.get(named(name).id).chances.rush_att.share.toFixed(1), want, name);
});
test('every NFL team has exactly one total a week, and it is what every line of that team’s players says', () => {
  const s = book.seasons[2026], played = new Set(s.games.filter((g) => g.length === 5).flatMap(([w, a, b]) => [`${w} ${a}`, `${w} ${b}`])), has = Object.entries(chances.weeks).flatMap(([t, weeks]) => weeks.flatMap((v, i) => (v ? [`${i + 1} ${t}`] : []))); assert.deepEqual(has.sort(), [...played].sort()); assert.equal(has.length, 32 * (s.through - 1), 'every team has had its one week off');
  const mine = new Map(); let lines = 0;
  for (const [id, weeks] of s.players) { const pos = index.byId.get(String(id))?.pos, f = book.fields[pos], at = (w, k) => w[f.indexOf(k) + 2] ?? 0; if (!OFFENSE.includes(pos) || pos === 'QB') continue; for (const w of weeks) { const t = chances.weeks[w[1]][w[0] - 1]; assert.equal(at(w, 'team_targets'), t[0], `${id} Week ${w[0]}`); lines++; const k = `${w[0]} ${w[1]}`; mine.set(k, (mine.get(k) ?? 0) + at(w, 'targets')); } }
  assert.ok(lines > 4000); let whole = 0; for (const [k, n] of mine) { const [w, t] = k.split(' '), all = chances.weeks[t][w - 1][0]; assert.ok(n <= all, k); whole += n / all; } assert.ok(whole / mine.size > 0.98, 'the players here have nearly all of each team’s targets; the rest are players with no MFL number');
});
/** By hand: his chances and his team's, from the saved lines and team totals. */
const hand = (p, key, a = 1, b = THROUGH) => { const f = book.fields[p.pos], lines = new Map((book.seasons[2026].players.find(([id]) => String(id) === p.id)?.[1] ?? []).map((w) => [w[0], w])), on = new Map(chances.on[p.id] ?? []); let his = 0, team = 0; if (!lines.size) return null;
  for (let w = a; w <= b; w++) { const score = p.weeks[w - 1], line = lines.get(w); if (typeof score !== 'number' || (!line && score !== 0)) continue; const t = line ? line[1] : on.get(w); if (!t) return null; his += line?.[f.indexOf(key) + 2] ?? 0; team += chances.weeks[t][w - 1][chances.fields.indexOf(key)]; } return team ? (100 * his) / team : null; };
test('one share on every page, and it is the one counted here', () => {
  const readers = new Map(['RB', 'WR', 'TE'].map((pos) => [pos, statReader({ box, positionOf: (id) => index.byId.get(id)?.pos })])), use = usageOf(book, index), [from, to] = recentWeeks(Math.min(index.through, chances.through)), pools = new Map(['RB', 'WR', 'TE'].map((pos) => [pos, new Map(savedPool(book, index, pos, THROUGH).players.map((q) => [q.mfl_id, q.s]))])); let checked = 0, empty = 0;
  for (const p of index.players) { if (!pools.has(p.pos)) continue; const b = box.byId.get(p.id); if (!b?.lines) continue; const want = hand(p, 'targets'); checked++; empty += b.zero > 0 && want !== null ? 1 : 0;
    near(b.chances?.targets?.share ?? null, want, p.name); near(STATS.tshare.rate(b.totals), want, p.name + ', roster'); near(readers.get(p.pos).value(p.id, statColumns([p.pos], book).find((c) => c.group === 'Share of his team' && c.label === 'Targets').key), want, p.name + ', every-figure columns'); near(pools.get(p.pos).get(p.id).share_targets ?? null, want, p.name + ', his page'); if (checked % 25 === 0) near(savedChances(book, index, p, 1, THROUGH)?.targets?.share ?? null, want, p.name + ', his page, a period');
    if (p.pos === 'RB') near(STATS.rshare.rate(b.totals), hand(p, 'rush_att'), p.name + ', rushes'); else near(USE[p.pos].find((c) => c.key === 'u:share').value(b), want, p.name + ', Statistics table');
    const late = hand(p, 'targets', from, to), got = use(p).share; near(got === null ? null : 100 * got, late, p.name + ', Market'); }
  assert.ok(checked > 450 && empty > 100, `${checked} players, ${empty} with a game that had none and a team that is settled`);
});
test('nobody’s share is higher than it was from his lines alone, and it is the same for everyone with no empty game', () => {
  let lower = 0, same = 0, none = 0; for (const p of index.players) { if (!['RB', 'WR', 'TE'].includes(p.pos)) continue; const b = box.byId.get(p.id); if (!b?.lines || b.unscored) continue; const f = book.fields[p.pos], lines = book.seasons[2026].players.find(([id]) => String(id) === p.id)[1].filter((w) => w[0] <= THROUGH), sum = (k) => lines.reduce((a, w) => a + (w[f.indexOf(k) + 2] ?? 0), 0), old = (100 * sum('targets')) / sum('team_targets'), now = b.chances?.targets?.share ?? null;
    if (now === null) { none++; assert.ok(b.zero > 0, p.name); } else if (b.zero) { lower++; assert.ok(now <= old + 1e-9, p.name); } else { same++; near(now, old, p.name); } } assert.ok(lower > 100 && same > 250 && none < 100, JSON.stringify({ lower, same, none }));
});
test('a traded player’s games use both teams, and a game log has each week’s own share', () => {
  const two = index.players.filter((p) => ['WR', 'RB', 'TE'].includes(p.pos)).map((p) => [p, savedBox(book, index, p)?.weeks ?? []]).find(([p, w]) => new Set(w.filter((x) => x.week <= THROUGH).map((x) => x.box.team)).size === 2 && box.byId.get(p.id)?.chances && !box.byId.get(p.id).zero && !box.byId.get(p.id).unscored), [p, weeks] = two, mine = weeks.filter((x) => x.week <= THROUGH);
  assert.equal(box.byId.get(p.id).chances.targets.team, mine.reduce((a, x) => a + chances.weeks[x.box.team][x.week - 1][0], 0), p.name); const first = mine[0], total = chances.weeks[first.box.team][first.week - 1][0]; near(first.box.share_targets, (100 * first.box.targets) / total, p.name); assert.equal(viewColumns('Usage', p.pos).find(([label]) => label === 'Target share %')[1](first.box), Math.round((100 * first.box.targets) / total));
});
test('every earlier season: no share above the old one, and a season’s page gives the same figure', () => {
  let changed = 0, none = 0, fewer = 0, out = 0; for (const year of Object.keys(book.seasons).map(Number).filter((y) => y !== 2026)) { const past = pastIndex(book, year, index), all = boxTotals(book, past, 1, past.regularThrough); for (const [number, g, , , line] of book.seasons[year].players) { const pos = book.groups[g]; if (!['RB', 'WR', 'TE'].includes(pos) || !line) continue; const f = book.fields[pos], at = (k) => line[f.indexOf(k) + 1] ?? 0, b = all.byId.get(String(number)), now = b.chances?.targets ?? null, own = chances.past[year].find((r) => r[0] === number);
    if (!own) { assert.deepEqual([now.his, now.team], [at('targets'), at('team_targets')]); continue; } if (own.length === 1) { none++; assert.equal(b.chances, null); continue; } changed++; if (now.his !== at('targets')) { fewer++; assert.ok(now.his < at('targets'), `${year} ${number}: a target in a week MFL has no score for is left out`); } else if (at('team_targets') > now.team) out++; } }
  assert.ok(changed > 3000 && none < 10, `${changed} settled, ${none} still unknown`); assert.ok(fewer < 40 && out < 40, `${fewer} and ${out} had a line in a week MFL has no score for, which isn’t a game`); const p = named('Derrick Henry'), line = seasonLine(book, index, p, 2020); assert.equal(line.totals.share_rush_att, line.chances.rush_att.share);
});
test('only shares.js divides by a team’s total, or reads one from a player’s line', () => {
  const files = walk(path.join(APP, 'src')).filter((f) => f.endsWith('.js')).map((f) => [path.relative(APP, f), fs.readFileSync(f, 'utf8').replace(/^\s*(?:\/\/|\/?\*).*$/gm, '')]), found = (re, but) => files.filter(([f, t]) => !but.includes(f) && re.test(t)).map(([f]) => f);
  assert.deepEqual(found(/team_(?:targets|receptions|rec_air_yards|rush_att)/, ['src/data/shares.js']), []); assert.deepEqual(found(/team_chances/, ['src/data/shares.js']), []); assert.deepEqual(found(/\bteam20\b/, ['src/data/shares.js', 'src/data/red_zone.js']), []); assert.deepEqual(found(/can read high/, []), [], 'the correction replaced the warning');
});
