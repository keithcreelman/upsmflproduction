// Moves together: every pair of move types on one player and on two, and the chains where one move depends on another. Which pairs may follow each other comes
// from docs/league_context_v1.md, or from a limit the planner states about itself; each says which. Made-up players only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,known,SEASON} from '../src/data/planner.js';
import {deal,ROOKIE,world,run,at,MINE,OTHER,NOW} from './lib/planner_world.mjs';

const CLOSES=at('2026-12-20T09:00:00-05:00'),EXTEND_BY=at('2027-01-03T09:00:00-05:00');
const cut=(id,when='end')=>({k:'cut',id,at:when}),ext=(id,years=1,first)=>({k:'ext',id,years,...(first?{first}:{})}),tag=id=>({k:'tag',id}),mym=(id,years=2)=>({k:'mym',id,years}),opt=id=>({k:'opt',id}),up=id=>({k:'up',id}),rs=(id,...to)=>({k:'rs',id,to});
const swap=(out,get,o={})=>({k:'trade',tid:'t'+(o.fid??OTHER),fid:OTHER,out,in:get,po:[],pi:[],cs:0,cg:0,...o});
const ok=r=>r.items.map(i=>i.ok),why=(r,n=1)=>r.items[n].why??'';
const WINDOWS=[['mym',CLOSES,null],['extend',EXTEND_BY,null]];

// One player of each kind, able to make every move his contract allows.
const V=['11',deal([5000],{cs:'Vet-WW',mym:1,e1:15000,e2:25000,tg:{p:18000,al:0,s:'offense'}}),{win:WINDOWS}];   // expiring veteran, claimed last week
const T=['12',deal([10000,10000,10000],{end:7500,cut:9000})];                                                            // veteran with three years left
const O=['13',deal([12000,12000],{...ROOKIE,op:17000,e1:22000,e2:32000,end:3000,cut:5000})];                            // 2025 first-rounder
const K=['14',deal([2000,2000],{...ROOKIE,e1:12000,e2:22000}),{st:'TAXI_SQUAD'}];                                       // drafted player on taxi
const B=['21',deal([6000,6000]),{fid:OTHER}],EXTRA=[V,T,O,K,B];

// [first move, second move, what the second one must say, or null when both count, where that comes from]
const PAIRS=[
 // the player is gone after a cut, and again after a trade
 ...[tag,mym,ext].map(f=>[cut('11','now'),f('11'),/being cut/,'a player who was cut has no contract']),
 [cut('12'),rs('12',8000,12000),/being cut/,'a cut contract can’t be moved'],[cut('12'),cut('12'),/being cut/,'one cut each'],[cut('13'),opt('13'),/being cut/,'§1.C6: nothing left to add a year to'],
 [cut('14'),up('14'),/being cut/,'gone from the taxi squad'],[cut('12'),swap(['12'],['21']),/already being cut/,'a cut player can’t be traded'],
 [swap(['12'],['21']),cut('12'),/being traded away/,'the other team’s player now'],[swap(['12'],['21']),rs('12',8000,12000),/being traded away/,'the other team’s player now'],
 [swap(['13'],['21']),opt('13'),/being traded away/,'the other team’s player now'],[swap(['14'],['21']),up('14'),/being traded away/,'the other team’s player now'],[swap(['13'],['21']),ext('13'),/being traded away/,'the other team’s player now'],
 // one new contract each
 [ext('11'),tag('11'),/being extended/,'§1.C8: can’t be extended and tagged in the same year'],[ext('11'),mym('11'),/being extended/,'§1.C3: only a one-year contract becomes a mid-year deal'],[ext('11'),ext('11',2),/extended twice/,'not settled by the rules'],
 [tag('11'),ext('11'),/being tagged/,'§1.C8: once tagged, never extended'],[tag('11'),mym('11'),/being tagged/,'§1.C8: once tagged, no mid-year deal'],[tag('11'),tag('11'),/being tagged/,'one tag each'],
 [mym('11'),tag('11'),/mid-year deal/,'§1.C8: the contract isn’t ending anymore'],[mym('11'),mym('11',3),/mid-year deal/,'§1.C3: already more than one year'],
 [opt('13'),ext('13'),/Use one or the other/,'§1.C6: both add the same season'],[ext('13'),opt('13'),/being extended/,'§1.C6: both add the same season'],[opt('13'),opt('13'),/rookie option/,'§1.A1: one option year'],
 [rs('12',8000,12000),rs('12',9000,11000),/being restructured/,'one restructure each'],[ext('14'),up('14'),/being extended/,'the added years are on the active roster already'],[up('14'),up('14'),/moving up/,'already up'],
 // the planner’s own limit: it says it can’t price these, and leaves the cut out
 ...[[ext('11'),'11'],[tag('11'),'11'],[mym('11'),'11'],[opt('13'),'13'],[rs('12',8000,12000),'12']].map(([m,id])=>[m,cut(id),/can’t price a cut after/,'the planner’s own limit']),
 [mym('11'),ext('11'),/mid-year deal/,'the planner’s own limit; §1.E example 3 allows it in 2027'],
 // these go together
 [ext('11'),swap(['11'],['21']),null,'§6.E3: the last thing a team does before a trade'],[tag('11'),swap(['11'],['21']),null,'§1.C8: a locked tag can be traded'],[mym('11'),swap(['11'],['21']),null,'§6.E2: the contract goes as it is'],
 [rs('12',8000,12000),swap(['12'],['21']),null,'§6.E2: the contract goes as it is'],[opt('13'),swap(['13'],['21']),null,'§6.E2: the contract goes as it is'],[up('14'),swap(['14'],['21']),null,'§1.B2: a trade is open to anyone on the roster'],
 [up('14'),cut('14','now'),null,'§1.D2: a call-up doesn’t stop a cut'],[up('14'),ext('14'),null,'§1.C4: the last contract year is what matters']
];
test('pairs on one player: the second move counts only when the rules let it follow the first, and otherwise says why',()=>{
 for(const [a,b,said,rule] of PAIRS){
  const r=run(EXTRA,[a,b]),alone=run(EXTRA,[a]),name=`${a.k} then ${b.k} (${rule}): ${why(r)}`;
  assert.equal(r.items[0].ok,true,'first: '+name+' '+(r.items[0].why??''));assert.equal(r.items[1].ok,said===null,name);
  if(said===null)continue;
  assert.match(why(r),said,name);assert.deepEqual([r.room,r.pen,r.lim,r.tags,r.mym,r.rs],[alone.room,alone.pen,alone.lim,alone.tags,alone.mym,alone.rs],'a move left out changes nothing: '+name);
 }
});
test('pairs on one player: a move that can’t follow is never counted in the other order without saying so',()=>{
 for(const [a,b] of PAIRS){const r=run(EXTRA,[b,a]);assert.ok(r.items.every(i=>i.ok||i.why.length>10),`${b.k} then ${a.k}`);}
});

// Two players: every kind of move with every kind, on different players. Nothing they do overlaps, so together they change the room by the sum of each.
const twin=([id,contract,p],n)=>[n,structuredClone(contract),structuredClone(p??{})];
const KINDS={cutNow:['12',id=>cut(id,'now')],cutLater:['12',id=>cut(id)],extend:['11',id=>ext(id)],extendTwo:['11',id=>ext(id,2)],tag:['11',tag],midYear:['11',id=>mym(id)],option:['13',opt],callUp:['14',up],restructure:['12',id=>rs(id,8000,12000)],tradeAway:['12',(id,n)=>swap([id],[n])]};
test('pairs on two players: both count, and together they change every season by exactly the two changes added up',()=>{
 let checked=0;
 for(const [a,[idA,moveA]] of Object.entries(KINDS))for(const [b,[idB,moveB]] of Object.entries(KINDS)){
  const from=id=>EXTRA.find(e=>e[0]===id),people=[twin(from(idA),'31'),twin(from(idB),'32'),['41',deal([6000,6000]),{fid:OTHER}],['42',deal([7000,7000,7000]),{fid:OTHER}]];
  const x=moveA('31','41'),y=moveB('32','42'),none=run(people,[]),one=run(people,[x]),two=run(people,[y]),both=run(people,[x,y]),name=a+' and '+b;
  assert.deepEqual(ok(both),[true,true],name+': '+JSON.stringify(both.items.map(i=>i.why)));assert.ok(both.room.every(known),name);
  for(let k=0;k<4;k++)assert.equal(both.room[k]-none.room[k],one.room[k]-none.room[k]+two.room[k]-none.room[k],`${name}, ${SEASON+k}`);
  const back=run(people,[y,x]);assert.deepEqual([back.room,back.pen,back.lim],[both.room,both.pen,both.lim],name+' in the other order');
  assert.equal(both.stop.some(s=>/offense tags/.test(s)),a==='tag'&&b==='tag',name+': one offense tag a team');checked++;
 }
 assert.equal(checked,100);
});

// ---- chains ----
const squad=(n,y,o={})=>Array.from({length:n},(_,i)=>[String(100+i),deal(y,o)]);
test('chain: a cut makes the room an extension needs',()=>{
 // 2027: 280,000 on the books. The extension adds 25,000, which is 5,000 too many until a 10,000 player goes for a 7,500 charge.
 const people=[...squad(28,[10000,10000],{end:2500}),['1',deal([5000],{e1:15000,e2:25000}),{win:WINDOWS}]],alone=run(people,[ext('1',2)]),first=run(people,[cut('100'),ext('1',2)]);
 assert.equal(alone.room[1],-5000);assert.match(alone.stop.join(' '),/2027 is .* over the cap/);
 assert.equal(first.room[1],2500,'300,000 − 270,000 − 25,000 − 2,500');assert.ok(!first.stop.some(s=>/over the cap/.test(s)));
});
test('chain: restructure then cut leaves the cut out; take the restructure out and the cut counts',()=>{
 const both=run([T],[rs('12',8000,12000),cut('12')]);assert.deepEqual(ok(both),[true,false]);assert.deepEqual(both.room.slice(1),[292000,288000,300000]);
 const left=run([T],[cut('12')]);assert.deepEqual(ok(left),[true]);assert.deepEqual(left.room.slice(1),[292500,300000,300000]);
});
test('chain: a tag waits behind an extension, and counts once the extension is out',()=>{
 const both=run([V],[ext('11'),tag('11')]);assert.deepEqual(ok(both),[true,false]);assert.equal(both.tags.offense,0);assert.equal(both.room[1],285000);
 const after=run([V],[tag('11')]);assert.deepEqual(ok(after),[true]);assert.equal(after.tags.offense,1);assert.equal(after.room[1],282000);
});
test('chain: trade a player away and nothing else can be planned for that player',()=>{
 const r=run(EXTRA,[swap(['13'],['21']),opt('13'),ext('13'),cut('13'),cut('13','now')]);assert.deepEqual(ok(r),[true,false,false,false,false]);
 assert.deepEqual(r.room,run(EXTRA,[swap(['13'],['21'])]).room);for(const i of r.items.slice(1))assert.match(i.why,/being traded away/);
});
test('chain: a player who comes in a trade can then be cut, restructured or optioned, and only after the trade',()=>{
 const get=[['51',deal([10000,10000,10000],{end:7500}),{fid:OTHER}],['12',deal([4000,4000])]];
 assert.deepEqual(ok(run(get,[swap(['12'],['51']),rs('51',8000,12000)])),[true,true]);
 const c=run(get,[swap(['12'],['51']),cut('51')]);assert.deepEqual(ok(c),[true,true]);assert.equal(c.room[1],292500,'nothing left but the 7,500 charge');
 const early=run(get,[rs('51',8000,12000),swap(['12'],['51'])]);assert.deepEqual(ok(early),[false,true]);assert.match(early.items[0].why,/Now with Away Team/);
});
test('chain: off injured reserve and over 30, a saved plan says so when it is checked again',()=>{
 // The planner has no move for injured reserve, so this is a saved call-up meeting a roster that changed underneath it.
 const people=st=>[['1',deal([4000,4000]),{st}],K,['15',deal([2000,2000]),{st:'TAXI_SQUAD',pos:'LB'}]],s=make(world(people('INJURED_RESERVE'),{filler:29})).capture({moves:[up('14')]});assert.equal(s.res.lim[0].players,30);assert.deepEqual(s.res.stop,[]);
 const c=make(world(people('ROSTER'),{filler:29})).recheck(s);assert.deepEqual(c.found,[{t:'roster',x:'Player 1 moved from injured reserve to the active roster.'},{t:'rule',x:'That is 31 on the active roster this season. The most allowed is 30.'}]);assert.match(c.res.stop.join(' '),/31 on the active roster/);
});

// Two moves after the same last spot: one fits, both together don't, and a spot opened first lets both in.
const LAST=[
 {name:'three-year',team:squad(5,[3000,3000,3000]),a:['1',V[1],V[2]],b:['2',V[1],V[2]],move:id=>mym(id,3),said:/7 three-year contracts in 2026/,free:cut('100','now')},
 {name:'loaded',team:squad(4,[3000,2000],{ld:1}),a:['1',V[1],V[2]],b:['2',V[1],V[2]],move:id=>ext(id,2,20000),said:/6 loaded contracts/,free:cut('100','now')},
 {name:'restructure',team:[],a:['1',T[1]],b:['2',T[1]],move:id=>rs(id,8000,12000),said:/4 restructures/,o:{used:{mym:{[MINE]:0},rsNext:{[MINE]:2}}}},
 {name:'mid-year',team:[],a:['1',V[1],V[2]],b:['2',V[1],V[2]],move:id=>mym(id),said:/5 mid-year deals/,o:{used:{mym:{[MINE]:3},rsNext:{[MINE]:0}}}},
 {name:'offense tag',team:[],a:['1',V[1]],b:['2',V[1]],move:tag,said:/2 offense tags/}
];
test('last spot: either move alone takes it, the two together break the limit, in either order',()=>{
 for(const c of LAST){
  const go=(...moves)=>run([...c.team,c.a,c.b],moves,{D:c.o}),x=c.move('1'),y=c.move('2');
  for(const m of [x,y]){const r=go(m);assert.deepEqual(ok(r),[true],c.name+': '+why(r,0));assert.deepEqual(r.stop,[],c.name);}
  for(const pair of [[x,y],[y,x]])assert.match(go(...pair).stop.join(' '),c.said,c.name);
  if(c.free){assert.deepEqual(go(c.free,x,y).stop,[],c.name+': a cut first opens a spot');}
 }
});
test('last spot: a three-year deal signed before the cut that makes room for it is still over when it is signed',()=>{
 const late=run([...squad(6,[3000,3000,3000]),V],[mym('11',3),cut('100','now')]);assert.equal(late.lim[0].three,6);assert.match(late.stop.join(' '),/number 7 when it’s signed.*Make room first/);
 assert.deepEqual(run([...squad(6,[3000,3000,3000]),V],[cut('100','now'),mym('11',3)]).stop,[]);
});
test('last spot: extend a taxi player and the added years are on the active roster, off the taxi count',()=>{
 const taxi=Array.from({length:10},(_,i)=>[String(200+i),structuredClone(K[1]),{st:'TAXI_SQUAD',pos:'LB'}]),r=run(taxi,[ext('200')]);
 assert.deepEqual(r.lim.map(l=>l.taxi),[10,10,0]);assert.equal(r.room[2],288000,'the added year counts in full');
});
