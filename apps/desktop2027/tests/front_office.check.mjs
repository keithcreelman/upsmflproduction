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

import { sampleOfficeRecords, sampleSubtotal, filterOfficeRecords, createRehearsal } from '../src/data/sim_front_office.js';
test('draft inventory preserves forfeiture and acquisition, projected slots unknown',()=>{
  for(const f of SIM_FRANCHISES){
    const {picks}=sampleOfficeRecords(f.id);
    assert.equal(picks.length,13);
    for(const status of ['Acquired','Forfeited']) assert.equal(filterOfficeRecords(picks,'status',status).length,1);
    assert.ok(picks.every(p=>p.slot===null));
    assert.equal(picks.filter(p=>p.original===f.name).length,12);
  }
});
test('ledger subtotal is incomplete and unknown never becomes zero',()=>{
  const {adjustments}=sampleOfficeRecords('0008');
  assert.deepEqual(sampleSubtotal(adjustments),{total:2000,known:1,count:2});
  assert.deepEqual(sampleSubtotal(filterOfficeRecords(adjustments,'year','2027')),{total:null,known:0,count:1});
  assert.deepEqual(sampleSubtotal([]),{total:null,known:0,count:0});
});
test('rehearsal checks instead of resubmitting and never changes sample roster',()=>{
  const pre=sampleRoster('0008');
  const run=createRehearsal('unconfirmed');
  assert.equal(run.check(),'Ready');
  assert.equal(run.submit(),'Not confirmed');
  assert.equal(run.submit(),'Not confirmed');
  assert.equal(run.check(),'Applied');
  assert.equal(run.submit(),'Applied');
  assert.equal(run.submissions,1);
  assert.equal(createRehearsal('rejected').submit(),'Not changed');
  assert.equal(createRehearsal('confirmed').submit(),'Applied');
  assert.deepEqual(sampleRoster('0008'),pre);
});
