// The years on an auction win. Rules: docs/league_context_v1.md A2, A3, C2, T3.1. Case numbers (LOD, LIM, W) are from the independent list for this area.
import test from 'node:test';
import assert from 'node:assert/strict';
import {auctionContracts,auctionWindow,auctionWin,checkYears,shapeOf,typeAfter} from '../src/data/auction_contracts.js';
import {CONTRACT_LOG} from '../src/data/contract_log_2026.js';
import {unpackRow} from '../src/data/contract_log.js';
import {officeTeam} from '../src/data/cap_team.js';
import {league,MINE} from './lib/planner_world.mjs';

const held=(loaded=0,three=0,unknown=0)=>({loaded,three,unknown}),K=n=>n*1000;
const check=(price,schedule,o={})=>checkYears({price:K(price),schedule:schedule.map(K),held:held(),room:K(200),season:2026,...o});
const why=r=>r.checks.filter(([ok])=>ok===false).map(([,t])=>t).join(' ');

test('every real auction contract of 2026 that the league recorded passes, with the same total and the same type',()=>{
 const real=CONTRACT_LOG.rows.map(unpackRow).filter(r=>r.kind==='myac'&&!r.void);assert.equal(real.length,67);
 for(const r of real){
  const [price]=r.was.years,x=checkYears({price,schedule:r.now.years,held:held(),room:1e6,status:r.was.type,season:2026});
  assert.equal(x.total,r.now.years.reduce((a,b)=>a+b,0),r.id);assert.equal(x.ok,true,r.id+' '+why(x));assert.equal(x.status,r.player==='17521'?'Rookie-FAA':r.now.type,r.id);
 }
});
test('the independent cases: loaded limit, 20% first year, whole total, no empty season',()=>{
 const fifth=check(30,[40,30,20],{held:held(4,2)});assert.deepEqual([fifth.ok,fifth.total,fifth.kind],[true,90000,'front']);assert.match(fifth.checks.map(c=>c[1]).join(' '),/after this: 5 of 5.*after this: 3 of 6/);   // LOD-01
 assert.match(why(check(30,[40,30,20],{held:held(5,2)})),/Loaded contracts after this: 6 of 5/);              // LOD-02, LOD-03
 const low=check(30,[17,33,40]);assert.equal(low.ok,false);assert.equal(low.least,18000);assert.match(why(low),/at least \$18,000, 20% of the total/);   // LOD-08
 assert.deepEqual([check(30,[18,71,1]).ok,check(30,[18,71,1]).kind],[true,'back']);                          // LOD-09
 assert.match(why(check(10,[20,10,0])),/at least \$1,000/);                                                  // LOD-10
 assert.match(why(check(30,[40,15])),/add up to \$55,000/);                                                  // LOD-11
 assert.equal(check(48,[48,48,48]).guarantee.amount,108000);                                                 // RST-13, first move
});
test('three-year contracts: the sixth is fine, the seventh isn’t, and a two-year deal uses no spot',()=>{
 assert.equal(check(10,[10,10,10],{held:held(0,5)}).ok,true);assert.match(why(check(10,[10,10,10],{held:held(0,6)})),/7 of 6/);   // LIM-01, LIM-02, W-31
 assert.equal(check(10,[10,10],{held:held(5,6)}).ok,true,'flat for two years needs neither limit');           // W-04
});
test('what the rules leave open or nobody knows is never a pass',()=>{
 const odd=check(30,[30,40,20]);assert.equal(odd.ok,false);assert.ok(odd.checks.some(([ok,t])=>ok===null&&/don’t say/.test(t)));   // LOD-A2
 for(const o of [{held:null},{held:held(4,0,1)},{room:null},{room:[K(5),K(50)]}]){const r=check(30,[40,20],o);assert.equal(r.ok,false,JSON.stringify(o));assert.ok(r.checks.some(([ok])=>ok===null));}
 assert.equal(check(30,[40,20],{room:K(9)}).ok,false);assert.equal(check(30,[40,20],{room:K(10)}).ok,true);
 assert.equal(check(30,[40,20],{room:K(39),won:false}).ok,false,'not won yet: his whole first year comes out of the room');
 assert.match(why(check(5,[8,2],{taxi:true})),/taxi squad can’t have a loaded/);assert.equal(check(5,[5,5],{taxi:true}).ok,true);
 assert.equal(checkYears({price:1500,schedule:[1500,1500],held:held(),room:1e6}).ok,false);assert.equal(checkYears({price:5000,schedule:[null,null],held:held(),room:1e6}).ok,false);
});
test('a small contract is described by the flat charge, never by a made-up guarantee',()=>{
 const g=check(1,[1,1,1]).guarantee;assert.deepEqual([g.amount,g.flat],[null,1000]);assert.match(g.why,/nothing in his last year/);
 assert.equal(check(5,[5,5]).guarantee.amount,7500);
});
test('who may have one, and until when',()=>{
 const people=[{id:'1',pos:'WR',type:'Vet-FAA',left:[9000]},{id:'2',pos:'WR',type:'Vet-FAA',left:[9000,9000]},{id:'3',pos:'WR',type:'Vet-ERA',left:[12000],got:{kind:'trade',on:'2026-08-01T12:00:00-04:00'}},{id:'4',pos:'WR',type:'Vet-WW',left:[1000],got:{kind:'blindBid',on:'2026-08-20T12:00:00-04:00'}},
  {id:'5',pos:'WR',type:'Vet-WW',left:[1000],got:{kind:'blindBid',on:'2026-10-20T12:00:00-04:00'}},{id:'6',pos:'WR',type:'Vet-WW',left:[1000]},{id:'7',pos:'WR',type:'Veteran',left:[1000]},{id:'8',pos:'LB',type:'Rookie-WW',left:[1000],st:'TAXI_SQUAD',got:{kind:'freeAgent',on:'2026-09-06T12:00:00-04:00'}}];
 const on=(day)=>{const s=league(people,{filler:0});s.snapshotDate=day;s.sourceCommitUtc=day+'T16:00:00Z';const a=auctionContracts(s,officeTeam(s,MINE));return Object.fromEntries(a.wins.map(w=>[w.row.id,w.state]));};
 assert.deepEqual(on('2026-09-06'),{1:'open',3:'open',4:'open',6:'unknown',8:'open'},'the last day still counts');
 assert.deepEqual(on('2026-09-07'),{1:'closed',3:'closed',4:'closed',6:'unknown',8:'closed'});
 const s=league(people,{filler:0});s.calendar.rows=[];assert.equal(auctionWindow(s,2026,'2026-08-01').open,null);assert.equal(auctionWin(officeTeam(s,MINE).rows.find(r=>r.id==='1'),auctionWindow(s,2026,'2026-08-01')).state,'unknown','no deadline is never open');
});
test('the contracts already set come from the league’s record, for the team that set them',()=>{
 const entry={id:'x',at:1788734099,team:MINE,player:'1',kind:'myac',void:false,was:{type:'Vet-FAA',years:[7000]},now:{type:'Vet-FAA-FL',years:[12000,1000,8000]}},s=league([{id:'1',pos:'WR',type:'Vet-FAA-FL',left:[12000,1000,8000]}]),t=officeTeam(s,MINE);
 const [one,...rest]=auctionContracts(s,t,[entry,{...entry,id:'y',team:'0002'},{...entry,id:'z',void:true}]).set;assert.equal(rest.length,0);assert.deepEqual([one.how,one.price,one.kind,one.row.id],['Free Agent Auction',7000,'front','1']);
 assert.equal(auctionContracts(s,t).recorded,false);assert.deepEqual(shapeOf([5,5]),{loaded:false,kind:'flat'});assert.equal(typeAfter('Vet-FAA-FL','back'),'Vet-FAA-BL');
});
