// The matchup figures, against small made-up seasons whose answers are worked out by hand here, never by the code being tested.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openWeek, playoffsFrom, phaseOf, schedule, records, boxFacts } from '../src/data/matchups.js';
import { placeWords, givesUp, givesWords, RANK_CHECK } from '../src/components/front_office/matchup_view.js';

const game = (week, opponent, us, them, more = {}) => ({ week, opponent, home: true, kickoff: null, us, them, final: us !== undefined && us !== null, ...more });
const games = { byTeam: {
  AAA: [game(1, 'BBB', 20, 10), game(2, 'CCC', 7, 7), game(3, 'BBB', null, null, { kickoff: 1000 }), game(4, 'CCC', null, null)],
  BBB: [game(1, 'AAA', 10, 20), game(3, 'AAA', null, null, { kickoff: 1000 })], CCC: [game(2, 'AAA', 7, 7), game(4, 'AAA', null, null)] } };

test('the week being played, and nothing once the season is over', () => { assert.equal(openWeek({ through: 15 }), 16); assert.equal(openWeek({ through: 17 }), null); assert.equal(playoffsFrom(2026), 15); });
test('a game is over, under way or ahead, and says nothing when its kickoff is not known', () => {
  assert.equal(phaseOf({ final: true }, 0), 'over'); assert.equal(phaseOf({ kickoff: 1000 }, 1000 * 1000), 'playing'); assert.equal(phaseOf({ kickoff: 1000 }, 999 * 1000), 'ahead'); assert.equal(phaseOf({ kickoff: null }, 5), null); assert.equal(phaseOf(null, 5), null);
});
test('records count finished games before the week only: wins, losses, ties and points a game', () => {
  const r = records(games, 3); assert.deepEqual([r.AAA.wins, r.AAA.losses, r.AAA.ties, r.AAA.games], [1, 0, 1, 2]); assert.equal(r.AAA.scored.value, 13.5); assert.equal(r.AAA.allowed.value, 8.5); assert.equal(r.BBB.allowed.value, 20);
  assert.deepEqual([r.BBB.allowed.most, r.BBB.allowed.least, r.BBB.allowed.of], [1, 3, 3]); assert.deepEqual([r.CCC.allowed.most, r.CCC.allowed.least], [3, 1]);
  assert.equal(records(games, 1), null, 'before Week 1 nobody has a record'); assert.equal(records(null, 3), null);
});
test('a player’s season splits into done, now and later; a finished game carries no matchup rank, and an unknown one stays unknown', () => {
  const finishes = [{ week: 1, points: 12.5, place: 3, of: 30, bye: false }, { week: 2, points: null, place: null, of: null, bye: false }], p = { id: '1', team: 'AAA', pos: 'WR', bye: 5, finishes, lineups: [null, null], later: [] };
  const allowed = { teams: { BBB: { WR: { rank: 1, of: 32, perGame: 30 } } } }, list = schedule(p, { through: 2, season: 2026 }, { games, allowed, now: 0 });
  assert.equal(list.length, 17); assert.deepEqual(list.slice(0, 5).map((w) => w.state), ['done', 'done', 'now', 'later', 'later']); assert.equal(list[0].points, 12.5); assert.equal(list[0].allows, null); assert.equal(list[1].points, null, 'no score is not a zero');
  assert.equal(list[2].allows.rank, 1); assert.equal(list[3].allows, null, 'nothing known about CCC'); assert.equal(list[4].bye, true); assert.deepEqual(list.filter((w) => w.playoffs).map((w) => w.week), [15, 16, 17]);
  assert.deepEqual(schedule(p, { through: 2, season: 2026 }, { games: null, now: 0 }), []);
});
test('team figures are added up from both sides of each game, and one missing player position stops all of them', () => {
  const book = { season: 2026, read: { box: null }, fields: { QB: ['pass_yds', 'pass_sacks', 'pass_ints', 'pass_att', 'rush_yds', 'rush_att'], RB: ['rush_yds', 'rush_att'] },
    seasons: { 2026: { through: 1, games: [[1, 'AAA', 'BBB', 20, 10]], players: [[1, [[1, 'AAA', 200, 3, 1, 30, 10, 2]]], [2, [[1, 'AAA', 90, 20]]], [3, [[1, 'BBB', 150, 1, 0, 25, 0, 0]]]] } } };
  const index = (extra = {}) => ({ season: 2026, byId: new Map([['1', { pos: 'QB' }], ['2', { pos: 'RB' }], ['3', { pos: 'QB' }], ...Object.entries(extra)]) }), f = boxFacts(book, index(), 2);
  assert.equal(f.teams.BBB.passYards.value, 200); assert.equal(f.teams.BBB.rushYards.value, 100); assert.equal(f.teams.BBB.sacks.value, 3); assert.equal(f.teams.AAA.sacked.value, 3); assert.equal(f.teams.AAA.passYards.value, 150); assert.equal(f.teams.AAA.runs.value, 22); assert.equal(f.through, 1);
  const short = { ...index() }; short.byId = new Map([['1', { pos: 'QB' }], ['3', { pos: 'QB' }]]); assert.equal(boxFacts({ ...book }, short, 2), null, 'a sum with somebody missing is not shown');
  assert.equal(boxFacts(null, index(), 2), null); assert.equal(boxFacts(book, { ...index(), season: 2025 }, 2), null);
});
test('a rank says its own direction', () => {
  // the word is the fifth of the league the place falls in, the same fifth the marks show: 7th of 32 begins 18.75% of the way down
  for (const [rank, word] of [[1, 'Allows a lot'], [7, 'Allows a lot'], [8, 'Above average'], [13, 'Above average'], [14, 'Average'], [20, 'Average'], [21, 'Below average'], [26, 'Below average'], [27, 'Allows little'], [32, 'Allows little']]) assert.equal(givesWords({ rank, of: 32 }), word, String(rank));
  assert.equal(givesUp({ rank: 1, of: 32 }), 'the most'); assert.equal(givesUp({ rank: 16, of: 32 }), '16th most'); assert.equal(givesUp({ rank: 17, of: 32 }), '16th fewest'); assert.equal(givesUp({ rank: 32, of: 32 }), 'the fewest'); assert.equal(placeWords({ most: 3, least: 30, of: 32 }), '3rd most');
});
test('the published check of the ranks covers every position once', () => { assert.deepEqual(RANK_CHECK.rows.map((r) => r[0]), ['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN']); });
