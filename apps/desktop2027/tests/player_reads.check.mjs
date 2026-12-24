// Earlier contracts and the depth chart. The rows have the league server's real shape (checked 2026-12-24); every value here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contractsFrom, depthFrom } from '../src/live/player_reads.js';
const row = (season, more = {}) => ({ season, franchise_id: '0007', team_name: `Name in ${season}`, salary: 8000, contract_year: 3, contract_length: 3, contract_status: 'Rookie', contract_info: 'CL 3| Ext: Someone', tcv: 24000, ...more });

test('earlier contracts: a row a season under that season’s team name, how long each had left, and nothing about people', () => {
  const body = { player_id: '5', contract_history: [row(2026), row(2020), row(2022, { contract_year: 1 }), row(2021, { contract_year: 2, salary: null }), row(2021, { salary: 1 }), row(2019, { contract_year: 0, contract_status: null, team_name: '' })], contracts: [{ origin_owner_name: 'Private Person' }] };
  const r = contractsFrom(body, 5, 2026); assert.deepEqual(r.seasons.map((x) => [x.season, x.through]), [[2022, 2022], [2021, 2022], [2020, 2022], [2019, null]], 'three left in 2020 is 2020, 2021 and 2022');
  assert.equal(r.seasons[1].salary, null, 'not recorded is not $0'); assert.deepEqual(r.seasons[2], { season: 2020, team: 'Name in 2020', salary: 8000, through: 2022, status: 'Rookie' }); assert.deepEqual([r.seasons[3].team, r.seasons[3].status], [null, null]);
  assert.doesNotMatch(JSON.stringify(r), /Private|Someone/); assert.equal(contractsFrom(body, 6, 2026), null, 'someone else’s answer'); assert.equal(contractsFrom({ player_id: '5' }, 5, 2026), null); assert.deepEqual(contractsFrom({ player_id: '5', contract_history: [] }, 5, 2026), { seasons: [] });
});
test('depth chart: each spot in order, with MFL numbers where there are any', () => {
  const body = { ok: true, source: 'espn', fetched_at: '2026-12-24T18:00:00.000Z', team: 'DAL', groups: [{ side: 'offense', label: 'Offense', rows: [{ slot: 'WR1', pos: 'WR', players: [{ name: 'A One', mfl: '5', injury: '' }, { name: 'B Two', mfl: '', injury: 'Out' }] }, { slot: 'QB', players: [] }] }] };
  assert.deepEqual(depthFrom(body, 'DAL'), { team: 'DAL', at: Date.parse('2026-12-24T18:00:00Z'), rows: [{ slot: 'WR1', side: 'Offense', players: [{ id: '5', name: 'A One', injury: null }, { id: null, name: 'B Two', injury: 'Out' }] }] });
  assert.equal(depthFrom(body, 'PHI'), null); assert.equal(depthFrom({ ok: false, error: 'x' }, 'DAL'), null);
});
