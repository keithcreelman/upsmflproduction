import test from 'node:test';
import assert from 'node:assert/strict';
import {gameModel,lineupRows,availablePlayers,projection} from '../src/data/sim_game_day.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
test('Game Day: sample 18 slots, one empty in week scenario, projections match Home',()=>{
 for(const f of SIM_FRANCHISES)for(const scenario of ['week','quiet']){
  const model=gameModel(f.id,scenario),rows=lineupRows(model);
  assert.equal(rows.length,18);assert.equal(rows.filter(r=>r.player).length,scenario==='week'?17:18);
  assert.equal(new Set(rows.filter(r=>r.player).map(r=>r.player.id)).size,rows.filter(r=>r.player).length);
  assert.equal(projection(rows),model.home.myProjected);
  assert.equal(model.scoreboard.length,12);
  assert.equal(model.scoreboard.find(r=>r.franchise.id===f.id).projection,model.home.myProjected);
  assert.equal(model.scoreboard.filter(r=>r.score==null).length,10);
 }
});
test('Game Day: sample lock, positional eligibility, no duplicate starter, changes only staged',()=>{
 const m=gameModel('0001','week'),key='slot-17';
 assert.deepEqual(availablePlayers(m,{},'slot-0'),[]);
 const candidates=availablePlayers(m,{},key);assert.ok(candidates.length);
 assert.ok(candidates.every(p=>['DL','LB','DB'].includes(p.pos)));
 const changes={[key]:candidates[0].id};
 assert.equal(lineupRows(m,changes).filter(r=>r.player).length,18);
 assert.equal(lineupRows(m).filter(r=>r.player).length,17);
 assert.ok(!availablePlayers(m,changes,'slot-15').some(p=>p.id===candidates[0].id));
});
