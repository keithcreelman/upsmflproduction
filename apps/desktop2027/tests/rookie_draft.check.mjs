import test from 'node:test';
import assert from 'node:assert/strict';
import {DRAFT_STATES,sampleProspects,makeMock,currentPick,draftStatus,selectMock,projectedPickCosts,contractForPick,ROUND_SIX} from '../src/data/sim_rookie.js';
import {sampleOfficeRecords} from '../src/data/sim_front_office.js';
test('draft: complete sample order and approved salaries, Front Office pick records reused',()=>{
 const m=makeMock('0008');
 assert.equal(m.order.length,72);assert.equal(new Set(m.order.map(p=>p.slot)).size,72);
 assert.equal(contractForPick('1.04').salary,12000);assert.equal(contractForPick('1.04').option.salary,17000);
 const c=projectedPickCosts('0008');
 assert.equal(c.rows.length,sampleOfficeRecords('0008').picks.filter(p=>p.year===2027).length);
 assert.equal(c.rows.find(p=>p.status==='Forfeited').range,null);assert.equal(c.min,21000);assert.equal(c.max,31000);
});
test('draft: mock rejects duplicates and stale confirmations and room cannot submit',()=>{
 const m=makeMock('0008'),p=sampleProspects()[0],slot=currentPick(m).slot;
 assert.ok(selectMock(m,p.id,slot));assert.equal(selectMock(m,p.id,slot),null);
 assert.equal(selectMock(m,p.id,currentPick(m).slot),null);
 assert.equal(draftStatus(p,m),'Selected');
 const room=makeMock('0008',{room:true});
 assert.equal(selectMock(room,20,currentPick(room).slot),null);
});
test('draft: Round 6 includes defense, kickers, punters; all six states represented',()=>{
 const m=makeMock('0008',{round:6}),players=sampleProspects();
 assert.deepEqual(new Set(players.map(p=>draftStatus(p,m))),new Set(DRAFT_STATES));
 for(const p of players.filter(p=>draftStatus(p,m)==='Available'))assert.ok(ROUND_SIX.includes(p.pos));
 for(const pos of ROUND_SIX)assert.ok(players.some(p=>p.pos===pos&&draftStatus(p,m)==='Available'));
 const bad=players.find(p=>draftStatus(p,m)==='Restricted');assert.equal(selectMock(m,bad.id,currentPick(m).slot),null);
});
