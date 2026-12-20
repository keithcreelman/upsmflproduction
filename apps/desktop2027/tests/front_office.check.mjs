import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleRoster, rosterSummary, salaryCommitments, filterRoster, YEARS } from '../src/data/sim_roster.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { homeFixtures } from '../src/data/sim_scenarios.js';
for (const f of SIM_FRANCHISES) {
  test('sample roster and Home agree: '+f.id, () => {
    const rows = sampleRoster(f.id), summary=rosterSummary(rows), home=homeFixtures(f.id).snapshot;
    assert.equal(summary.count,home.market.roster.have);
    assert.equal(summary.expiring,home.contracts.count);
    assert.equal(summary.tagCandidates,home.contracts.tagCandidates);
    assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
    assert.equal(rows.every(r=>r.cut===null),true);
    for(const year of YEARS) assert.equal(salaryCommitments(rows,year),rows.filter(r=>r.end>=year).map(r=>r.salaries[YEARS.indexOf(year)]).reduce((a,b)=>a+b,0));
  });
}
test('filters combine and no results stay empty',()=>{
  const rows=sampleRoster('0008');
  assert.equal(filterRoster(rows,{term:'expiring'}).length,18);
  assert.equal(filterRoster(rows,{term:'tag',pos:'QB'}).length,2);
  assert.equal(filterRoster(rows,{query:'nonexistent'}).length,0);
  assert.equal(filterRoster(rows,{query:' sample player a '}).length,2);
  assert.equal(salaryCommitments(rows,2099),null);
});
