import test from 'node:test';
import assert from 'node:assert/strict';
import {samplePlayers,rankSamplePlayers} from '../src/data/sim_players.js';
import {statisticsPopulation,weeklyFinish,scoreWindow,researchRow,displayStatistics} from '../src/data/sim_statistics.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
test('Statistics and Players share exact scores, ranks and denominators for every sample franchise',()=>{
  for(const f of SIM_FRANCHISES){
    const source=statisticsPopulation(f.id);
    assert.deepEqual(source,rankSamplePlayers(samplePlayers(f.id)));
    const filtered=displayStatistics(source,{position:'QB',minimum:true});
    assert.ok(filtered.every(p=>p.pos==='QB'&&p.games>=7));
    assert.deepEqual(filtered,source.filter(p=>p.pos==='QB'&&p.games>=7));
  }
});
test('weekly finishes use competition rank and preserve true zero and missing scores',()=>{
  const pop=[{pos:'QB',weeks:[10]},{pos:'QB',weeks:[10]},{pos:'QB',weeks:[0]},{pos:'QB',weeks:[null]},{pos:'RB',weeks:[20]}];
  assert.deepEqual(pop.map(p=>weeklyFinish(pop,p,0)),[{rank:1,denom:3},{rank:1,denom:3},{rank:3,denom:3},{rank:null,denom:3},{rank:1,denom:1}]);
});
test('research windows and value never fabricate missing scores or salaries',()=>{
  assert.deepEqual(scoreWindow({weeks:[0,null,10]},0,3),{games:2,total:10,ppg:5});
  assert.deepEqual(scoreWindow({weeks:[null]},0,1),{games:0,total:null,ppg:null});
  const row=researchRow({weeks:Array(14).fill(null),points:null,salaries:[null,null],end:null});
  for(const k of ['prior','recent','move','low','high','value','escalation'])assert.equal(row[k],null);
  for(const p of statisticsPopulation('0008').map(researchRow)){
    if(p.ownership==='Free agent'){assert.equal(p.value,null);assert.equal(p.escalation,null);}
  }
});
