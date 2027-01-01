// Where next year's picks can land and what they cost. The expected places come from the league's written order for the Rookie Draft and from
// tests/lib/playoffs_league.mjs, which plays the brackets on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {league,playOut as byHand} from './lib/playoffs_league.mjs';
import {currentView} from '../src/components/game_day/playoffs/model.js';
import {allEndings,playOut,oneOrder,firstRoundCost,pickRange,draftPlan,orderBoard,laterPicks,PLAYOFF_ROUNDS} from '../src/components/draft/order_model.js';
import {rookieSalary,rookieContract} from '../src/format/index.js';
// The league's own words: 1.01 bowl winner, 1.02 runner-up, 1.03 and 1.04 the winner and loser of the other semifinal losers' game, 1.05 and 1.06 the Week 16
// game between the first-round losers. The other bracket is 1.07 and 1.08 (Week 16), 1.09 loser and 1.10 winner of the semifinal losers' game, 1.11, 1.12 champion.
const PLACE={hawktuah:{final:[1,2],third:[3,4],placement:[5,6]},championship:{placement:[7,8],third:[10,9],final:[12,11]}};
const PAY=[15000,14000,13000,12000,11000,10000,9000,8000,7000,6000,5000,5000],BITS=Array.from({length:128},(_,n)=>Array.from({length:7},(_,i)=>n>>i&1));
const NOW=Date.parse('2026-12-22T16:00:00Z')/1000;
const landed=(key,bits,ids)=>{const {winners,losers}=byHand(bits),base=key==='hawktuah'?6:0,out={};for(const g of ['final','third','placement']){out[ids[base+winners[g]-1]]=PLACE[key][g][0];out[ids[base+losers[g]-1]]=PLACE[key][g][1];}return out;};
const flat=o=>Object.entries(o).sort().map(String).join('|'),opened=(over={})=>{const {s,ids}=league({through:14,...over});return {s,ids,view:currentView(s,ids[0],NOW)};};
test('rookie salaries: the written scale for every pick, and the fourth year adds $5,000 in Round 1 only',()=>{
 PAY.forEach((v,i)=>assert.equal(rookieSalary({round:1,pick:i+1}),v,'1.'+(i+1)));
 for(const [round,v] of [[2,5000],[3,2000],[4,2000],[5,2000],[6,1000]])for(const pick of [1,12])assert.equal(rookieSalary({round,pick}),v);
 assert.equal(rookieContract('1.04').option.salary,17000);assert.ok(!rookieContract('2.01').option);
});
test('every way a bracket can end, before it starts, matches the brackets played by hand',()=>{
 const {view,ids}=opened();
 for(const key of ['championship','hawktuah']){
  const want=new Set(BITS.map(b=>flat(landed(key,b,ids)))),got=allEndings(view.sides[key]).map(e=>flat(Object.fromEntries(e)));
  assert.equal(new Set(got).size,got.length,'each ending once');assert.deepEqual(new Set(got),want,key);
 }
});
test('finished games stay finished: after each week the endings are only those that agree with the results so far',()=>{
 const bits={championship:[1,0,0,1,0,1,0],hawktuah:[0,1,1,0,1,0,1]},known={15:2,16:5,17:7};
 for(const through of [15,16,17]){
  const {view,ids}=opened({through,bits});
  for(const key of ['championship','hawktuah']){
   const want=new Set(BITS.filter(b=>b.slice(0,known[through]).every((x,i)=>x===bits[key][i])).map(b=>flat(landed(key,b,ids))));
   assert.deepEqual(new Set(allEndings(view.sides[key]).map(e=>flat(Object.fromEntries(e)))),want,key+' after Week '+through);
  }
 }
});
test('one full order: twelve different teams, the champion last, and the higher seed winning out gives the order the rules say',()=>{
 const {view,ids}=opened(),order=oneOrder(view,g=>g.high),want=[];
 for(const key of ['championship','hawktuah'])for(const [id,n] of Object.entries(landed(key,[0,0,0,0,0,0,0],ids)))want[n-1]=id;
 assert.deepEqual(order,want);assert.equal(new Set(order).size,12);assert.equal(order[11],ids[0]);
 assert.equal(oneOrder({sides:null},g=>g.high),null,'no order before the playoff teams are set');
});
test('two picks never land on the same place, so their cost together is not the two ranges added up',()=>{
 const {view,ids}=opened();
 for(const [a,b] of [[6,7],[0,1],[8,11],[2,9]]){
  const cost=[];for(const c of BITS.map(x=>landed('championship',x,ids)))for(const h of BITS.map(x=>landed('hawktuah',x,ids))){const at={...c,...h};cost.push(PAY[at[ids[a]]-1]+PAY[at[ids[b]]-1]);}
  assert.deepEqual(firstRoundCost(view,[ids[a],ids[b]]),{min:Math.min(...cost),max:Math.max(...cost)},a+' and '+b);
 }
 assert.deepEqual(firstRoundCost(view,[]),{min:0,max:0});
 // Before the playoff teams are set: any two different places, so 1.11 and 1.12 at least and 1.01 and 1.02 at most.
 assert.deepEqual(firstRoundCost({sides:null},[ids[0],ids[1]]),{min:10000,max:29000});
});
test('a pick shows only the range its team can still reach, and the whole round’s range when nothing is known',()=>{
 assert.deepEqual(pickRange(1,[1,2,3,4]),{min:12000,max:15000});assert.deepEqual(pickRange(1,[12]),{min:5000,max:5000});
 assert.deepEqual(pickRange(1,null),{min:5000,max:15000});assert.deepEqual(pickRange(2,[1]),{min:5000,max:5000});
});
test('my picks: earned by and held by stay apart, traded picks are listed, and Round 6 is always the team’s own and can’t be traded',()=>{
 const {s,ids}=opened({through:16,change:(s,ids)=>{for(const p of s.draft.inventory)if(p.originalFranchiseId===ids[6]&&p.round===1)p.holderFranchiseId=ids[0];else if(p.originalFranchiseId===ids[0]&&p.round===2)p.holderFranchiseId=ids[3];}});
 const mine=draftPlan(s,ids[0],NOW),rows=mine.rows.map(p=>[p.round,p.originalFranchiseId,p.own,p.tradeable]);
 assert.deepEqual(rows.at(-1),[6,ids[0],true,false]);assert.equal(mine.rows.filter(p=>p.round===6).length,1);assert.equal(mine.rows.at(-1).places,null);
 assert.deepEqual(rows.filter(r=>r[0]===1).map(r=>[r[1],r[2]]),[[ids[6],false],[ids[0],true]],'the better pick first');
 assert.deepEqual(mine.traded.map(p=>[p.round,p.holderFranchiseId]),[[2,ids[3]]]);
 // Rounds 3, 4 and 5 at $2,000 and Round 6 at $1,000. The two firsts: H1 can only be 1.01 or 1.02, the top seed only 1.11 or 1.12.
 assert.deepEqual([mine.min,mine.max],[7000+14000+5000,7000+15000+5000]);
});
test('all picks: one line a team, best place first, with a holder for each playoff round and none made up',()=>{
 const {s,ids}=opened({change:(s,ids)=>{s.draft.inventory=s.draft.inventory.filter(p=>!(p.originalFranchiseId===ids[4]&&p.round===3));}});
 const {rows,year}=orderBoard(s,NOW);assert.equal(year,2027);assert.equal(rows.length,12);assert.deepEqual([...PLAYOFF_ROUNDS],[1,2,3,4,5]);
 assert.equal(rows.find(r=>r.franchiseId===ids[4]).cells[2].holder,null);assert.ok(rows.every((r,i)=>!i||rows[i-1].places[0]<=r.places[0]));
});
test('picks two years out: a team’s own six, at the round’s cost, with Round 6 never tradeable',()=>{
 assert.deepEqual(laterPicks(2026).map(p=>[p.year,p.round,p.range.min,p.range.max,p.tradeable]),[[2028,1,5000,15000,true],[2028,2,5000,5000,true],[2028,3,2000,2000,true],[2028,4,2000,2000,true],[2028,5,2000,2000,true],[2028,6,1000,1000,false]]);
});
test('playing a bracket out never changes a game that is over',()=>{
 const {view,ids}=opened({through:17,bits:{championship:[1,1,0,1,0,0,1],hawktuah:[0,0,0,0,0,0,0]}});
 assert.equal(flat(Object.fromEntries(playOut(view.sides.championship,()=>{throw Error('asked about a finished game');}))),flat(landed('championship',[1,1,0,1,0,0,1],ids)));
});
