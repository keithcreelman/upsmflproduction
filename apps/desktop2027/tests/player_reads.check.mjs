// Earlier contracts and the depth chart. The rows have the league server's real shape (checked 2026-12-24); every value here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contractsFrom, depthFrom } from '../src/live/player_reads.js';
import { pastTeamName } from '../src/data/past_team_names.js';
import { HELD_TEAM } from '../src/components/league/history_model.js';
// Made-up names, in the shape of the built history: the names this build may show, season by season. 2021's 0003 is one it holds back.
const BUILT = { teams: { 2019: { '0007': ['Built 2019', 'a'] }, 2020: { '0007': ['Built 2020', 'a'], '0003': ['Other 2020', 'b'] }, 2021: { '0007': ['Built 2021', 'a'], '0003': [HELD_TEAM, 'b'] }, 2022: { '0007': ['Built 2022', 'a'] } } };
const row = (season, more = {}) => ({ season, franchise_id: '0007', team_name: `Name in ${season}`, salary: 8000, contract_year: 3, contract_length: 3, contract_status: 'Rookie', contract_info: 'CL 3| Ext: Someone', tcv: 24000, ...more });

test('earlier contracts: a row a season under that season’s team name, how long each had left, and nothing about people', () => {
  const body = { player_id: '5', contract_history: [row(2026), row(2020), row(2022, { contract_year: 1 }), row(2021, { contract_year: 2, salary: null }), row(2021, { salary: 1 }), row(2019, { contract_year: 0, contract_status: null, team_name: '' })], contracts: [{ origin_owner_name: 'Private Person' }] };
  const r = contractsFrom(body, 5, 2026, BUILT); assert.deepEqual(r.seasons.map((x) => [x.season, x.through]), [[2022, 2022], [2021, 2022], [2020, 2022], [2019, null]], 'three left in 2020 is 2020, 2021 and 2022');
  assert.equal(r.seasons[1].salary, null, 'not recorded is not $0'); assert.deepEqual(r.seasons[2], { season: 2020, team: 'Built 2020', salary: 8000, through: 2022, status: 'Rookie' }); assert.deepEqual([r.seasons[3].team, r.seasons[3].status], ['Built 2019', null], 'the answer left the name out; the built history has it');
  assert.doesNotMatch(JSON.stringify(r), /Private|Someone/); assert.equal(contractsFrom(body, 6, 2026), null, 'someone else’s answer'); assert.equal(contractsFrom({ player_id: '5' }, 5, 2026), null); assert.deepEqual(contractsFrom({ player_id: '5', contract_history: [] }, 5, 2026), { seasons: [] });
});
test('a past season’s team name is only ever one the built history shows for that season', () => {
  const said = (season, more, book = BUILT) => contractsFrom({ player_id: '5', contract_history: [row(season, more)] }, 5, 2026, book).seasons[0].team;
  assert.equal(said(2021, { franchise_id: '0003', team_name: 'Name Held Back' }), HELD_TEAM, 'a name the build holds back');
  assert.equal(said(2020, { franchise_id: 3, team_name: 'Name Held Back' }), 'Other 2020', 'a team number is a team number, however it is written');
  assert.equal(said(2022, { franchise_id: '0003', team_name: 'Built 2022' }), HELD_TEAM, 'that team isn’t in that season’s names, and the name belongs to another');
  assert.equal(said(2018, { team_name: 'Built 2019' }), HELD_TEAM, 'a season with no names');
  assert.equal(said(2020, {}, null), HELD_TEAM, 'no built history at all: never the live name');
  // an answer without a team number: the name has to be one of that season's
  const loose = (season, team_name, franchise_id) => said(season, { franchise_id, team_name });
  assert.equal(loose(2020, ' other  2020 \u{1F3C6}'), 'Other 2020', 'the built spelling'); assert.equal(loose(2020, 'Built 2021'), HELD_TEAM, 'right name, wrong season'); assert.equal(loose(2020, 'Name Held Back', 'x'), HELD_TEAM);
  assert.equal(loose(2020, ''), null, 'nothing recorded is not a name under review'); assert.equal(loose(2020, '\u{1F3C6}'), HELD_TEAM); assert.equal(said(2018, { team_name: null }), null);
  assert.equal(pastTeamName({ season: 2020, franchiseId: '0007', name: 'x' }), HELD_TEAM, 'by default it asks the build’s own history, and a public build has none');
});
test('depth chart: each spot in order, with MFL numbers where there are any', () => {
  const body = { ok: true, source: 'espn', fetched_at: '2026-12-24T18:00:00.000Z', team: 'DAL', groups: [{ side: 'offense', label: 'Offense', rows: [{ slot: 'WR1', pos: 'WR', players: [{ name: 'A One', mfl: '5', injury: '' }, { name: 'B Two', mfl: '', injury: 'Out' }] }, { slot: 'QB', players: [] }] }] };
  assert.deepEqual(depthFrom(body, 'DAL'), { team: 'DAL', at: Date.parse('2026-12-24T18:00:00Z'), rows: [{ slot: 'WR1', side: 'Offense', players: [{ id: '5', name: 'A One', injury: null }, { id: null, name: 'B Two', injury: 'Out' }] }] });
  assert.equal(depthFrom(body, 'PHI'), null); assert.equal(depthFrom({ ok: false, error: 'x' }, 'DAL'), null);
});
