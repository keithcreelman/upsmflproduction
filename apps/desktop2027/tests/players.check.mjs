import test from 'node:test';
import assert from 'node:assert/strict';
import { samplePlayers, rankSamplePlayers, filterPlayers, rankText, PPG_MINIMUM, SAMPLE_WEEKS, lastFourScoredPPG } from '../src/data/sim_players.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { sampleRoster } from '../src/data/sim_roster.js';
test('research source uses same contracts as Front Office and keeps no score distinct from zero',()=>{
  assert.equal(lastFourScoredPPG({weeks:[100,10,null,0,20,null,30]}),15);
  assert.equal(lastFourScoredPPG({weeks:[null,null]}),null);
  assert.equal(lastFourScoredPPG({weeks:[null,0]}),0);
  for(const f of SIM_FRANCHISES){
    const rows=samplePlayers(f.id);
    const owned=filterPlayers(rows,{ownership:'My roster'});
    assert.equal(owned.length,30);
    assert.deepEqual(owned.map(r=>r.salaries),sampleRoster(f.id).map(r=>r.salaries));
    assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
    const missing=rows.find(p=>p.games===0);
    assert.equal(missing.points,null);assert.equal(missing.ppg,null);
    assert.ok(rows.some(p=>p.weeks.includes(0)));
    for(const r of rows){
      assert.equal(r.weeks.length,SAMPLE_WEEKS.length);
      assert.equal(r.games,r.weeks.filter(Number.isFinite).length);
      if(r.games)assert.equal(r.ppg,r.points/r.games);
    }
  }
});
test('position ranks are competition ranks, eligibility unchanged by displayed filter',()=>{
  const ranked=rankSamplePlayers([
    {key:'a',pos:'QB',points:100,ppg:10,games:10},
    {key:'b',pos:'QB',points:100,ppg:10,games:10},
    {key:'c',pos:'QB',points:20,ppg:20,games:1},
    {key:'d',pos:'QB',points:null,ppg:null,games:0},
    {key:'e',pos:'RB',points:15,ppg:1.5,games:10}
  ]);
  assert.deepEqual(ranked.map(r=>r.pointsRank),[1,1,3,null,1]);
  assert.deepEqual(ranked.map(r=>r.ppgRank),[1,1,null,null,1]);
  assert.equal(ranked[0].pointsDenom,3);assert.equal(ranked[0].ppgDenom,2);
  assert.equal(rankText(null,2),'Not available');assert.equal(rankText(1,2),'1 of 2');
  const actual=rankSamplePlayers(samplePlayers('0008'));
  assert.deepEqual(filterPlayers(actual,{position:'QB'}),actual.filter(p=>p.pos==='QB'));
  assert.ok(actual.filter(p=>p.games<PPG_MINIMUM).every(p=>p.ppgRank===null));
});
test('injury scope keeps return estimate and original sample date',()=>{
  const rows=samplePlayers('0008');
  const injured=filterPlayers(rows,{injury:'Injured reserve'});
  assert.equal(injured.length,1);
  assert.equal(injured[0].returnEstimate,'Through season end');
  assert.match(injured[0].returnSource,/Feb 15, 2027/);
});
