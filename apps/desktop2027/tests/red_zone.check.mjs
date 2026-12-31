// Red-zone rushing: what the saved copy holds, what the reader says about it, and what a missing game or season says instead of a zero. The five players' counts are the ones worked out
// from the plays on December 29, 2026, apart from this copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { RED_ZONE_NOTE, redZoneSums, zoneTo } from '../src/data/red_zone.js';
import { TEAM_LEAST } from '../src/data/shares.js';
import { boxTotals, pastIndex } from '../src/data/statistics_model.js';

const book = readStatistics(APP), zone = book.red_zone, FIRST = 2011, GROUPS = book.groups;
const made = (more = {}) => ({ seasons: { 2026: { regular: 14, through: 3, players: [[1, [[1, 'DET'], [2, 'DET'], [3, 'DET']]], [2, [[1, 'BUF'], [2, 'BUF']]], [3, [[2, 'NO']]]] }, 2025: { regular: 14 } },
  red_zone: { season: 2026, through: 3, fields: ['in20', 'in10', 'in5', 'td', 'team20', 'kneels'], players: [[1, [[1, 5, 3, 1, 1, 6], [2, 0, 0, 0, 0, 5], [3, 9, 9, 9, 9, 9]]], [2, [[1, 6, 1, 0, 0, 14, 2]]], [3, [[2]]]], past: { 2025: [[1, 12, 40, 20, 10, 8, 50], [4, 1]] } }, ...more });

test('sums, by hand: only the weeks asked for, zeros left off the end of a line count, and a game with none is a real 0', () => {
  const s = redZoneSums(made(), 2026, 1, 2); assert.deepEqual(s.get('1'), { in20: 5, in10: 3, in5: 1, td: 1, kneels: 0, lines: 2 });
  assert.deepEqual(redZoneSums(made(), 2026, 2, 2).get('1'), { in20: 0, in10: 0, in5: 0, td: 0, kneels: 0, lines: 1 }); assert.equal(redZoneSums(made(), 2026, 2, 2).get('3').in20, 0, 'he played and had none');
  assert.ok(Object.isFrozen(s.get('1')));
});
test('unknown is never 0: a game whose plays aren’t saved, a player who isn’t listed, weeks this copy hasn’t got and a copy without the section', () => {
  const b = made(); assert.equal(redZoneSums(b, 2026, 1, 2).has('2'), false, 'Week 2 has a box score and no plays, so his sums aren’t known'); assert.equal(redZoneSums(b, 2026, 1, 1).get('2').kneels, 2, 'Week 1 is all there');
  assert.equal(redZoneSums(b, 2026, 1, 1).has('3'), false, 'no game that week'); assert.equal(redZoneSums(b, 2026, 1, 3).has('99'), false);
  assert.equal(redZoneSums(b, 2026, 1, 4), null, 'Week 4 isn’t in it'); assert.equal(redZoneSums(b, 2026, 3, 2), null); assert.equal(redZoneSums(b, 2026, 0, 2), null);
  for (const none of [null, undefined, {}, { ...b, red_zone: undefined }, { ...b, red_zone: { ...b.red_zone, fields: ['in5', 'in10', 'in20', 'td', 'team20', 'kneels'] } }]) assert.equal(redZoneSums(none, 2026, 1, 2), null);
});
test('an earlier season answers for its whole regular season and nothing else', () => {
  const b = made(); assert.equal(redZoneSums(b, 2025, 1, 14).get('1').in20, 40); assert.deepEqual(redZoneSums(b, 2025, 1, 14).get('4'), { in20: 0, in10: 0, in5: 0, td: 0, kneels: 0, lines: 1 });
  for (const [from, to] of [[1, 13], [2, 14], [1, 17], [5, 5]]) assert.equal(redZoneSums(b, 2025, from, to), null); assert.equal(redZoneSums(b, 2010, 1, 13), null, 'no season before the first');
});
test('the counts carry no team total and no share, because those have one place of their own (shares.js), and the note says what is left out', () => {
  assert.equal(TEAM_LEAST, 20); assert.match(RED_ZONE_NOTE, /Kneel-downs are left out[^.]*official rushing statistics still include them/);
  assert.deepEqual(Object.keys(redZoneSums(made(), 2026, 1, 1).get('1')), ['in20', 'in10', 'in5', 'td', 'kneels', 'lines']);
});
test('the saved copy, this season: five players, Weeks 1 to 14', () => {
  const s = redZoneSums(book, 2026, 1, 14), parts = boxTotals(book, index, 1, 14).byId, box = new Map(book.seasons[2026].players), sum = (id, pos, key) => { const at = book.fields[pos].indexOf(key) + 2; return box.get(Number(id)).filter((w) => w[0] <= 14).reduce((a, w) => a + (w[at] ?? 0), 0); };
  // [id, position, in 20, in 10, in 5, his rushing touchdowns from anywhere, the ones from inside the 20, kneel-downs, his team's runs inside the 20]
  for (const [name, id, pos, in20, in10, in5, every, td, kneels, team20] of [['Gibbs', 16162, 'RB', 63, 34, 23, 17, 14, 0, 72], ['Henry', 12626, 'RB', 56, 34, 23, 12, 11, 0, 70], ['Allen', 13589, 'QB', 28, 18, 16, 12, 11, 10, 93], ['Burrow', 14777, 'QB', 15, 9, 7, 5, 5, 9, 55]]) {
    const r = s.get(String(id)); assert.match(book.names[id], new RegExp(name)); assert.deepEqual([r.in20, r.in10, r.in5, r.td, r.kneels], [in20, in10, in5, td, kneels], name); const c = parts.get(String(id)).chances.rush_in20; assert.deepEqual([c.his, c.team], [in20, team20], name + ', every game he played has a line'); assert.equal(sum(id, pos, 'rush_tds'), every, name + ', every rushing touchdown'); assert.ok(Math.abs(c.share - (100 * in20) / team20) < 1e-9);
  }
  assert.equal(Math.round(parts.get('16162').chances.rush_in20.share), 88); assert.equal(redZoneSums(book, 2026, 1, 15).size, zone.players.length); assert.equal(redZoneSums(book, 2026, 1, 16), null, 'Week 16 isn’t in this copy');
});
test('the saved copy, every season: closer counts are part of wider ones, and they agree with what it already had', () => {
  assert.deepEqual(Object.keys(zone.past).map(Number), Array.from({ length: 15 }, (_, i) => FIRST + i)); let checked = 0;
  for (const [year, s] of Object.entries(book.seasons)) {
    const now = Number(year) === 2026, sums = redZoneSums(book, Number(year), 1, now ? s.through : s.regular), listed = new Map(now ? [] : s.players.map((p) => [String(p[0]), p]));
    for (const [id, r] of sums) {
      assert.ok(r.in5 <= r.in10 && r.in10 <= r.in20 && r.td <= r.in20 && r.lines > 0, year + ' ' + id); if (now) continue;
      const p = listed.get(id), pos = GROUPS[p[1]], of = (key) => p[4][book.fields[pos].indexOf(key) + 1] ?? 0; checked++; assert.ok(['QB', 'RB'].includes(pos)); assert.equal(r.lines, p[4][0], 'the games in his box score');
      assert.ok(of('rush_att') >= r.in20 + r.kneels && of('rush_tds') >= r.td, year + ' ' + id); if (pos === 'RB') assert.deepEqual([r.in20, r.in5], [of('rush_att_i20'), of('rush_att_i5')], year + ' ' + id);
    }
    if (!now) assert.equal(sums.size, s.players.filter((p) => ['QB', 'RB'].includes(GROUPS[p[1]]) && p[4]).length, year + ': everyone with a box score is here');
  }
  assert.equal(checked, 3408);
});

// ---------- on a player's page ----------
import { onPage, drawn, read } from './lib/planner_page.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { playerIndex } from '../src/data/player_index.js';
import { STARTABLE_LEAST, startableWeeks, topTwelveWeeks } from '../src/data/starter_level.js';
import { savedBox, savedPool, savedSeasons } from '../src/data/profile_saved.js';
import { officialText, shareText } from '../src/components/player/red_zone.js';
import { body } from '../src/components/player/sections.js';
const S = readPinnedProjection(APP), index = playerIndex(S), ready = (data) => ({ state: 'ready', data, saved: true }), who = (name) => index.players.find((p) => p.name === name);
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };   // the Overview's charts watch their own width
/** The page as the build shows it with the saved copy and no league connection. */
const page = (name, tab, { view = {}, from = book } = {}) => { const p = who(name); assert.ok(p, name);
  return onPage(() => { const parts = body({ p, index, snapshot: S, me: '0008', view, full: false, redraw() {}, open() {}, tab() {}, facts: { depth: () => ({ state: 'loading' }), news: () => ({ state: 'loading' }), contracts: () => ({ state: 'loading' }), book: from, past: savedSeasons(book, index, p), regular: ready(savedPool(book, index, p.pos, index.regularThrough)), everyWeek: ready(savedPool(book, index, p.pos, index.through)), box: ready(savedBox(book, index, p)) } }, tab);
    const box = drawn(parts), sections = new Map(box.children.map((s) => [s.children[0]?.children[0]?.children[0]?.textContent, s])), stats = [...sections.get('Statistics')?.all((n) => n.className === 'pp-stat' || n.attrs?.class === 'pp-stat') ?? []].map((n) => n.children.map((c) => c.textContent)); return { text: read(parts), names: [...sections.keys()], stats, sections }; }); };

test('Player Profile, a running back: the four counts with their places, his share, his official carries, and no count twice', () => {
  const { text, stats } = page('Jahmyr Gibbs', 'Performance'), row = (label) => stats.filter((r) => r[0] === label);
  assert.deepEqual(['Rush in 20', 'Rush in 10', 'Rush in 5', 'Rush TD in 20'].map((l) => row(l).map((r) => r[1])), [['63'], ['34'], ['23'], ['14']]); assert.match(row('Rush in 20')[0][3], /^1st of \d+$/); assert.deepEqual([row('Rush TD')[0][1], row('Red-zone carries').length, row('Carries inside the 5').length, row('Targets in 20').length], ['17', 0, 0, 1]);
  assert.match(text, /Team share: 63 of 72 team chances, 88%/); assert.match(text, /Official rush attempts 260, no kneel-downs/); assert.doesNotMatch(text, /Top-12 Weeks/, 'that one is for quarterbacks'); assert.doesNotMatch(text, /undefined|NaN/);
});
test('Player Profile, a quarterback: kneel-downs on their own line, and Top-12 Weeks apart from Boom to bust and from the startable line', () => {
  const { text, names, stats, sections } = page('Josh Allen', 'Performance'), t = topTwelveWeeks(who('Josh Allen'), index);
  assert.deepEqual(['Rush in 20', 'Rush in 10', 'Rush in 5', 'Rush TD in 20', 'Rush att'].map((l) => stats.find((r) => r[0] === l)[1]), ['28', '18', '16', '11', '91']); assert.match(text, /Team share: 28 of 93 team chances, 30%/); assert.match(text, /Official rush attempts 91, 10 of them kneel-downs/);
  assert.deepEqual(names.slice(0, 3), ['Boom to bust', 'Top-12 Weeks', 'Statistics']); const own = read([sections.get('Top-12 Weeks')]); assert.ok(own.includes(`${Math.round(t.share)}%, ${t.top} of ${t.games} games`), own); assert.doesNotMatch(read([sections.get('Boom to bust')]), /top-12/i); assert.doesNotMatch(own, /QB1|startable week/i);
  assert.match(read([sections.get('Boom to bust')]), new RegExp(`Startable weeks ${Math.round(startableWeeks(who('Josh Allen'), index).share)}%`), 'the startable line is still there');
  // the season's own summary gives the same figure, for a quarterback; other positions keep theirs
  assert.ok(page('Josh Allen', 'Overview').text.includes(`${Math.round(t.share)}%Top-12 Weeks, ${t.top} of ${t.games} games`)); assert.match(page('Jahmyr Gibbs', 'Overview').text, /\d+ of \d+weeks in the top 12 at RB/); assert.doesNotMatch(page('Josh Allen', 'Overview').text, /Red-zone rushing/, 'Overview isn’t longer for it');
  assert.ok(STARTABLE_LEAST > 1);
});
test('Player Profile: an earlier season has its own figures, and what isn’t on record says so and is never a zero', () => {
  const past = page('Derrick Henry', 'Performance', { view: { season: 2020 } }), z = redZoneSums(book, 2020, 1, 13).get('12626'), c = boxTotals(book, pastIndex(book, 2020, index), 1, 13).byId.get('12626').chances.rush_in20; assert.equal(c.his, z.in20); assert.equal(past.stats.find((r) => r[0] === 'Rush in 20')[1], String(z.in20)); assert.match(past.text, new RegExp(`Team share: ${c.his} of ${c.team} team chances, ${Math.round(c.share)}%`)); assert.match(past.text, /2020, Weeks 1–13/);
  const { red_zone, ...without } = book, none = page('Josh Allen', 'Performance', { from: without }); assert.match(none.text, /Red-zone rushingNot on record/);  assert.ok(page('Jahmyr Gibbs', 'Performance', { from: without }).stats.some((r) => r[0] === 'Rush in 20'), 'with no block, the older figures stay');
  assert.doesNotMatch(page('CeeDee Lamb', 'Performance').text, /Red-zone rushing|Team share:/, 'quarterbacks and running backs only');
  assert.equal(shareText({ his: 6, team: 14, share: null }), '6 of 14'); assert.match(shareText({ his: 0, team: 0, share: null }), /had no rush inside the 20/); assert.match(shareText(null), /not on record.*isn’t settled/); assert.equal(officialText(5, 1), 'Official rush attempts 5, 1 of them a kneel-down'); assert.equal(officialText(1088, 0), 'Official rush attempts 1,088, no kneel-downs');
});

// ---------- on the Statistics page ----------
import { USE, ZONE_COLUMNS, SAME_AS_ZONE, columnName, hasZone, standardGroups } from '../src/data/statistics_columns.js';
import { statColumns as columnsOf } from '../src/data/statistics_model.js';
const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'], statColumns = (pos) => columnsOf([pos], book);

test('Statistics: one name is one quantity at every position, and one quantity has one name', () => {
  // every number a box score can hold, each different, so two columns agree only when they read the same thing
  const keys = [...new Set(POSITIONS.flatMap((pos) => USE[pos].flatMap((c) => { const seen = []; const every_ = new Proxy({}, { get: (_, k) => { if (typeof k === 'string') seen.push(k); return 7; } }); c.value({ totals: every_, counted: every_, games: 3 }); return seen; })))], box = Object.fromEntries(keys.map((k, i) => [k, 1000 + i * i * 37 + i]));
  const figure = new Map(), label = new Map();
  for (const pos of Object.keys(USE)) for (const c of USE[pos]) { const v = c.value({ totals: box, counted: box, games: 3 }).toFixed(6);
    assert.equal(figure.get(c.name) ?? v, v, `${pos} ${c.name}: the same name for another figure`); figure.set(c.name, v); assert.equal(label.get(v) ?? c.name, c.name, `${pos} ${c.name}: another name for the same figure`); label.set(v, c.name); }
  assert.equal(USE.WR.find((c) => c.key === 'u:yds').label, 'Rush + rec yds', 'rushing yards aren’t quietly in receiving yards'); assert.equal(USE.QB.find((c) => c.key === 'u:int').label, 'INT thrown'); assert.equal(USE.DB.find((c) => c.key === 'u:int').label, 'INT');
  assert.deepEqual(['Rush att/G', 'Targets/G'].map((l) => ['RB', 'Flex-O'].every((pos) => USE[pos].some((c) => c.label === l))), [true, true]);
  // the every-figure groups: at one position, no two columns can share a printed name
  for (const pos of POSITIONS) { const names = statColumns(pos).map((c) => columnName(c.group, c.label)); assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], pos); }
  assert.equal(columnName('Passing', 'Interceptions'), 'INT thrown'); assert.equal(columnName('Coverage and takeaways', 'Interceptions'), 'INT'); assert.equal(columnName('Share of his team', 'Targets'), 'Target share'); assert.equal(columnName('Rushing', 'Carries'), 'Rush att'); assert.equal(columnName('Elsewhere', 'Its own'), 'Its own');
});
test('Statistics: the names changed and no key did, so a saved view still opens', () => {
  const keys = (pos) => USE[pos].map((c) => c.key.slice(2)).join(' ');
  assert.deepEqual(['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'].map(keys), ['att car pyds ptd int ryds rtd', 'car tgt yds td', 'tgt share rec yds td', 'tgt share rec yds td', 'fgag fg fga fgp fifty xp', 'pg punts avg in20 tb', 'tkl solo sk qbh tfl ff', 'tkl solo tfl sk pd int ff', 'tkl solo pd int ff tfl sk']);
  assert.ok(statColumns('RB').some((c) => c.key === 's:Rushing:Carries')); assert.ok(statColumns('WR').some((c) => c.key === 's:Receiving:Targets'));
});
test('Statistics: red-zone rushing is for quarterbacks and running backs, and nobody’s table opens with it', () => {
  assert.deepEqual(['all', ...Object.keys(USE)].filter(hasZone), ['QB', 'RB']); assert.deepEqual(ZONE_COLUMNS.map((c) => c.label), ['Rush in 20', 'Rush in 10', 'Rush in 5', 'Rush TD in 20', 'Share in 20']);
  for (const pos of ['all', ...Object.keys(USE)]) assert.ok(!standardGroups(pos).includes('redzone'), pos);
  const rb = statColumns('RB').filter((c) => ZONE_COLUMNS.some((z) => z.label === columnName(c.group, c.label))).map((c) => c.key); assert.deepEqual(rb, [...SAME_AS_ZONE], 'the box-score columns that repeat one of these are the ones left out beside it');
});
test('when the plays stop sooner than the scores the figures say through which week, and never vanish', () => {
  const b = made(); assert.deepEqual([zoneTo(b, 2026, 2), zoneTo(b, 2026, 9), zoneTo(b, 2025, 14), zoneTo({}, 2026, 9), zoneTo(null, 2026, 9)], [2, 3, 14, null, null]); assert.ok(redZoneSums(b, 2026, 1, zoneTo(b, 2026, 9)).size);
});
