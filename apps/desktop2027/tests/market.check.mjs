import test from 'node:test';
import assert from 'node:assert/strict';
import {marketModel,filterMarket,validateSampleDraft,MARKET_STATES} from '../src/data/sim_market.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
import {statisticsPopulation} from '../src/data/sim_statistics.js';
test('Market sample amounts and roster agree with Home; source rankings agree with Players and Statistics',()=>{
  for(const f of SIM_FRANCHISES){
    const m=marketModel(f.id),population=statisticsPopulation(f.id);
    assert.equal(m.players.length,population.length);
    for(const p of m.players){
      const expected=population.find(r=>r.key===p.key);
      assert.equal(p.points,expected.points);assert.equal(p.ppgRank,expected.ppgRank);assert.equal(p.pointsDenom,expected.pointsDenom);
    }
    assert.equal(m.roster.length,m.home.market.roster.have);
    assert.equal(m.submitted.entries.length,m.home.market.pendingBids);
    assert.equal(m.capRoom,null);assert.equal(m.projectedRoom,null);assert.equal(m.dropPenalty,null);
  }
});
test('eight eligibility states include both window scenarios without claiming live eligibility',()=>{
  const blind=marketModel('0008'),fc=marketModel('0008','first-come');
  assert.deepEqual(new Set([...blind.players,...fc.players].map(p=>p.state)),new Set(MARKET_STATES));
  const locked=filterMarket(blind.players,{preset:'released'});
  assert.equal(locked.length,2);
  assert.ok(locked.every(p=>p.state==='Locked'&&p.release.salary===null&&p.release.eligible>p.release.when));
  assert.deepEqual(locked.map(p=>p.release),filterMarket(marketModel('0001').players,{preset:'released'}).map(p=>p.release));
});
test('draft preparation requires sample eligibility, positive whole amount and replacement drop; submit always refused',()=>{
  const model=marketModel('0008'),player=model.players.find(p=>p.state==='Bid');
  const base={model,player,amount:1000,drop:model.roster[0].id};
  assert.deepEqual(validateSampleDraft(base),{canPrepare:true,canSubmit:false,errors:[],capRoom:null,dropPenalty:null});
  for(const invalid of [{amount:0},{amount:1.5},{amount:-1},{drop:''},{drop:'wrong'},{player:model.players.find(p=>p.state==='Locked')}]) {
    const outcome=validateSampleDraft({...base,...invalid});assert.equal(outcome.canPrepare,false);assert.equal(outcome.canSubmit,false);
  }
});
test('menus name the position group, the salary and what a cut costs; a code that isn’t a position is never shown',async()=>{
  const {optionText,NO_POSITION}=await import('../src/components/market/options.js');
  const p={name:'Sample One',pos:null,rawPos:'XX',rosterStatus:'TAXI_SQUAD',contract:{currentSalary:5000}};
  assert.equal(optionText(p),'Sample One · $5,000 · taxi squad');assert.equal(NO_POSITION,'Position not listed');
  const active={...p,rosterStatus:'ROSTER'};
  assert.equal(optionText(active,{cost:1500}),'Sample One · $5,000 · $1,500 cut penalty');assert.equal(optionText(active,{cost:0}),'Sample One · $5,000 · no cut penalty');assert.equal(optionText({...active,contract:null},{cost:null}),'Sample One · salary not on file · cut cost not known');
});
