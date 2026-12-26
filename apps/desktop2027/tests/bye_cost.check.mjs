// The bye planner, against answers found by trying every lineup and by hand. Made-up players only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {byeCost,byeFill} from '../src/data/bye_cost.js';
import {bruteBest,rng} from './lib/lineup_brute.mjs';
// exactly the players a full lineup needs (QB, 2 RB, 2 WR, TE, 2 flex, superflex, PK, PN, 2 DL, 2 LB, 2 DB, a defensive flex), plus one spare RB and one spare QB
const SHAPE=[['QB',20],['QB',18],['RB',14],['RB',13],['RB',9],['WR',15],['WR',14],['WR',12],['WR',11],['TE',10],['PK',8],['PN',7],['DL',9],['DL',8],['DL',7],['LB',10],['LB',9],['DB',8],['DB',7]];
const squad=(off={})=>SHAPE.map(([pos,avg],i)=>({id:String(100+i),pos,status:'active',bye:off[i]??5,avg})),avgOf=list=>id=>list.find(p=>p.id===id)?.avg??null;
test('a bye costs what the replacement gives up, and nothing when nobody is off',()=>{
 const p=squad({2:9}),c=byeCost({players:p,week:9,average:avgOf(p)});   // the 14-point RB is off, the 9-point RB comes in
 assert.deepEqual([c.off,c.cost,c.empty],[['102'],5,0]);assert.equal(c.full,tenth(c.without+5));
 assert.deepEqual([byeCost({players:p,week:10,average:avgOf(p)}).cost,byeCost({players:p,week:10,average:avgOf(p)}).off],[0,[]]);
});
const tenth=n=>Math.round(n*10)/10;
test('a spot nobody can fill costs all of the missing player’s average, and is said',()=>{
 const p=squad({11:9}),c=byeCost({players:p,week:9,average:avgOf(p)});assert.deepEqual([c.cost,c.empty],[7,1],'the only punter');
});
test('taxi, injured reserve and players already out count in neither lineup, so only the byes are measured',()=>{
 const p=squad({2:9,3:9});p[4].status='taxi';const all=byeCost({players:p,week:9,average:avgOf(p)}),less=byeCost({players:p,week:9,average:avgOf(p),absent:['103']});
 assert.ok(all.cost>0);assert.deepEqual(less.off,['102'],'he is out anyway, so his bye costs nothing');assert.ok(less.cost<all.cost||less.full<all.full);
});
test('a missing average that decides the lineup makes the cost unknown, never lower',()=>{
 const p=squad({11:9});p[11].avg=null;const c=byeCost({players:p,week:9,average:avgOf(p)});assert.deepEqual([c.cost,c.full,c.unknown],[null,null,['111']]);
});
test('a bye that isn’t known makes the cost not known, never nothing, and says whose; so does having no NFL team',()=>{
 for(const change of [{bye:null},{bye:undefined},{nflTeam:'FA',bye:5},{nflTeam:null,bye:null}])for(const i of [2,4]){   // a starter, and the RB who would come in
  const p=squad({3:9});Object.assign(p[i],change);const c=byeCost({players:p,week:9,average:avgOf(p)});assert.deepEqual([c.cost,c.full,c.without,c.notKnown],[null,null,null,[p[i].id]],JSON.stringify(change));
  assert.deepEqual(byeFill({players:p,week:9,average:avgOf(p),free:[{id:'1',pos:'RB',team:'BUF',bye:5,average:30,ranked:true}]}),[],'what a free agent would add isn’t known either');
 }
 const none=squad();none[2].bye=null;assert.equal(byeCost({players:none,week:9,average:avgOf(none)}).cost,null,'nobody known to be off is not nobody off');
 // someone who can't be in the lineup anyway doesn't matter
 const away=squad({3:9});Object.assign(away[2],{bye:null,status:'taxi'});assert.deepEqual([byeCost({players:away,week:9,average:avgOf(away)}).notKnown,byeCost({players:away,week:9,average:avgOf(away)}).cost!==null],[[],true]);
});
test('400 made-up rosters: both lineups are the best there are',()=>{
 let costly=0;
 for(let seed=1;seed<=400;seed++){const r=rng(seed),p=SHAPE.concat([['RB',0],['WR',0],['TE',0],['LB',0],['DB',0]]).map(([pos],i)=>({id:String(100+i),pos,status:'active',bye:r()<.25?9:6,avg:Math.round(r()*200)/10})),c=byeCost({players:p,week:9,average:avgOf(p)});
  const best=list=>bruteBest(list.map(x=>({id:x.id,pos:x.pos,points:x.avg,risky:false,must:false,may:true})));const a=best(p),b=best(p.filter(x=>x.bye!==9));
  assert.equal(c.empty,a[0]-b[0],'seed '+seed);assert.ok(Math.abs(c.full-a.at(-1))<.051&&Math.abs(c.without-b.at(-1))<.051,'seed '+seed);if(c.cost>0)costly++;}
 assert.ok(costly>300);
});
test('free agents: only those who play that week and would add points, in the order of their season average',()=>{
 const p=squad({2:9}),fa=(id,pos,average,more={})=>({id,pos,team:'BUF',bye:5,average,ranked:true,...more});
 const free=[fa('1','RB',12),fa('2','RB',13),fa('3','RB',15,{bye:9}),fa('4','RB',30,{team:null}),fa('5','RB',30,{ranked:false}),fa('6','RB',30,{bye:null}),fa('7','RB',null),fa('8','PN',6),fa('9','QB',19),fa('10','RB',8)];
 // that week the 9-point RB starts: a 19 QB takes the superflex from 18 (+1); a 13 RB replaces the 9 (+4); a 12 RB adds 3; an 8 RB and a 6 punter add nothing
 assert.deepEqual(byeFill({players:p,week:9,average:avgOf(p),free}).map(f=>[f.id,f.adds]),[['9',1],['2',4],['1',3]]);
 const q=squad({11:9});assert.deepEqual(byeFill({players:q,week:9,average:avgOf(q),free:[fa('8','PN',6)]}).map(f=>[f.id,f.adds,f.fills]),[['8',6,true]]);assert.deepEqual(byeFill({players:p,week:9,average:avgOf(p),free:[]}),[]);
});
test('whoever fills an empty spot is listed even when many others have a higher average',()=>{
 const p=squad({11:9}),many=Array.from({length:12},(_,i)=>({id:String(i+1),pos:i%2?'RB':'WR',team:'BUF',bye:5,average:25-i,ranked:true}));
 const list=byeFill({players:p,week:9,average:avgOf(p),free:[...many,{id:'99',pos:'PN',team:'BUF',bye:5,average:4,ranked:true}]});assert.equal(list.length,6);assert.deepEqual([list[0].id,list[0].adds,list[0].fills],['99',4,true]);assert.deepEqual(list.slice(1).map(f=>f.average),[25,24,23,22,21]);
});
test('a free agent who would replace a player without an average is never credited with his whole average',()=>{
 const p=squad({2:9});p[4].avg=null;   // the only healthy RB behind the starter has no average
 assert.deepEqual(byeFill({players:p,week:9,average:avgOf(p),free:[{id:'1',pos:'RB',team:'BUF',bye:5,average:12,ranked:true}]}),[]);
});
