// The same player, pick or spot wanted twice, and trades that break a limit for either team. The last part drives the planner page's own add, change, take out and
// undo (src/components/front_office/desk.js) against a stand-in for the page. Made-up players only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make} from '../src/data/planner.js';
import {planBook} from '../src/data/plans.js';
import {createStore} from '../src/core/store.js';
import {officeTeam} from '../src/data/cap_team.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {plansFor} from '../src/components/front_office/deals.js';
import {deal,league,run,world,MINE,OTHER} from './lib/planner_world.mjs';

const THIRD='0003',cut=(id,when='end')=>({k:'cut',id,at:when}),ext=(id,years=1,first)=>({k:'ext',id,years,...(first?{first}:{})}),rs=(id,...to)=>({k:'rs',id,to}),tag=id=>({k:'tag',id});
const swap=(out,get,o={})=>({k:'trade',tid:'t'+(o.fid??OTHER),fid:OTHER,out,in:get,po:[],pi:[],cs:0,cg:0,...o}),mirrored=m=>({...m,fid:MINE,out:m.in,in:m.out,po:m.pi,pi:m.po,cs:m.cg,cg:m.cs});
const ok=r=>r.items.map(i=>i.ok),squad=(from,n,y,o={},p={})=>Array.from({length:n},(_,i)=>[String(from+i),deal(y,o),p]);
const TWO=[['1',deal([10000,10000],{end:5000})],['2',deal([8000,8000]),{fid:OTHER}],['3',deal([7000,7000]),{fid:THIRD}]];

test('conflict: one player in two plans: each plan is worked out on its own, and neither changes the other',()=>{
 const p=make(world(TWO)),b=planBook(createStore({getItem:()=>null,setItem:()=>{},removeItem:()=>{}}),MINE,2027);
 b.setMoves([cut('1')]);const first=b.plan.id;b.add();b.setMoves([swap(['1'],['2'])]);const second=b.plan.id,room=id=>{b.open(id);const r=p.evaluate(b.plan);assert.deepEqual(ok(r),[true]);return r.room[1];};
 assert.deepEqual([room(first),room(second),room(first)],[295000,292000,295000]);
});
test('conflict: one player sent in two trades, or got in two, counts once and the second trade says why',()=>{
 const out=run(TWO,[swap(['1'],['2']),swap(['1'],['3'],{fid:THIRD})]);assert.deepEqual(ok(out),[true,false]);assert.match(out.items[1].why,/Player 1 is already being traded away/);assert.equal(out.room[1],292000);
 const get=run([...TWO,['4',deal([5000,5000])]],[swap(['1'],['2']),swap(['4'],['2'])]);assert.deepEqual(ok(get),[true,false]);assert.match(get.items[1].why,/already coming in another trade/);assert.equal(get.room[1],287000);
});
test('conflict: a pick can be sent once, only by the team that holds it',()=>{
 const o={D:{picks:[{y:2027,r:2,o:MINE,h:MINE},{y:2027,r:2,o:OTHER,h:THIRD}]}},send=pick=>swap([],['2'],{po:[pick]});
 const r=run(TWO,[send('2027-2-0001'),swap([],['3'],{fid:THIRD,po:['2027-2-0001']})],o);assert.deepEqual(ok(r),[true,false]);assert.match(r.items[1].why,/don’t hold one of those picks/);assert.equal(r.picks.filter(p=>p.r===2).length,0);
 assert.match(run(TWO,[swap(['1'],[],{pi:['2027-2-0002']})],o).items[0].why,/Away Team doesn’t hold one of those picks/);
});
test('conflict: a player on a third team, or on your own, can’t come from this one',()=>{
 for(const id of ['3','1'])assert.match(run([...TWO,['4',deal([5000,5000])]],[swap(['4'],[id])]).items[0].why,/isn’t with Away Team/);
});
test('conflict: a plan and a trade for the same player, in both orders',()=>{
 const people=[['1',deal([10000,10000,10000],{end:7500})],['2',deal([8000,8000]),{fid:OTHER}]];
 const cutFirst=run(people,[cut('1'),swap(['1'],['2'])]);assert.deepEqual(ok(cutFirst),[true,false]);assert.match(cutFirst.items[1].why,/already being cut/);assert.equal(cutFirst.room[1],292500);
 const tradeFirst=run(people,[swap(['1'],['2']),cut('1')]);assert.deepEqual(ok(tradeFirst),[true,false]);assert.equal(tradeFirst.pen[1],0,'no charge for a player you no longer have');assert.equal(tradeFirst.room[1],292000);
});

// Each trade is looked at from both teams, as the trade planner does. "24 hours" is the time the rules give a team a trade put over a contract limit.
const sides=(people,m,o)=>({mine:run(people,[m],o),theirs:run(people,[mirrored(m)],{...o,f:OTHER})});
const HAS={fid:OTHER};
test('trade limits: five loaded contracts is fine and a sixth is a 24-hour warning, for whichever team gets it',()=>{
 const L={ld:1},plain=(id,p)=>[id,deal([5000,5000]),p],full=(n,p)=>squad(100,n,[4000,6000],L,p);
 const mine=n=>sides([...full(n),plain('1'),['2',deal([4000,6000],L),HAS]],swap(['1'],['2'])),theirs=n=>sides([...full(n,HAS),['1',deal([4000,6000],L)],plain('2',HAS)],swap(['1'],['2']));
 assert.deepEqual([mine(4).mine.lim[1].loaded,mine(4).mine.warn],[5,[]]);const over=mine(5);assert.match(over.mine.warn.join(),/6 loaded contracts.*24 hours/);assert.deepEqual(over.theirs.warn,[]);
 assert.deepEqual([theirs(4).theirs.lim[1].loaded,theirs(4).theirs.warn],[5,[]]);const other=theirs(5);assert.match(other.theirs.warn.join(),/6 loaded contracts.*24 hours/);assert.deepEqual(other.mine.warn,[]);
 assert.deepEqual(sides([...full(4),['1',deal([4000,6000],L)],['2',deal([4000,6000],L),HAS]],swap(['1'],['2'])).mine.warn,[],'one loaded contract for another');
});
test('trade limits: a seventh three-year contract, counted by the years left next season',()=>{
 // four seasons on the books here means three years left in 2027: this season plus an extension already made
 const long=(from,n,p)=>squad(from,n,[3000,3000,3000,3000],{},p),mine=n=>sides([...long(100,n),['1',deal([5000,5000])],...long(2,1,HAS)],swap(['1'],['2'])),theirs=n=>sides([...long(100,n,HAS),...long(1,1),['2',deal([5000,5000]),HAS]],swap(['1'],['2']));
 assert.deepEqual([mine(5).mine.lim[1].three,mine(5).mine.warn],[6,[]]);assert.match(mine(6).mine.warn.join(),/7 three-year contracts in 2027.*24 hours/);assert.deepEqual(mine(6).theirs.warn,[]);
 assert.deepEqual([theirs(5).theirs.lim[1].three,theirs(5).theirs.warn],[6,[]]);assert.match(theirs(6).theirs.warn.join(),/7 three-year contracts in 2027.*24 hours/);
});
test('trade limits: the cap, to the dollar, for either team',()=>{
 const big=(from,p)=>squad(from,29,[10000,10000],{},p),o=charge=>({D:{booked:{[MINE]:0,[OTHER]:charge}}});
 // The other team: 290,000 for 29 players, one leaves for 10,000 and one arrives at 12,000: 292,000. Charges of 8,000 reach the limit, 8,001 pass it.
 const people=[...big(200,HAS),['1',deal([12000,12000])]],at=charge=>sides(people,swap(['1'],['200']),o(charge));
 assert.equal(at(8000).theirs.room[1],0);assert.ok(!at(8000).theirs.stop.some(s=>/over the cap/.test(s)));assert.equal(at(8001).theirs.room[1],-1);assert.match(at(8001).theirs.stop.join(),/2027 is \$1 over the cap/);assert.ok(!at(8001).mine.stop.length);
 const me=sides([...big(100),['300',deal([22000,22000]),HAS]],swap(['100'],['300'])).mine;assert.equal(me.room[1],-2000);assert.match(me.stop.join(),/\$2,000 over the cap/);
});
test('trade limits: 30 players for 2027, for either team',()=>{
 const many=(n,p)=>squad(100,n,[1000,1000],{},p),pk={'2027-6-0001':{taxi:true},'2027-6-0002':{taxi:true}},two=[['1',deal([1000,1000])],['2',deal([1000,1000])]];
 const go=n=>sides([...many(n,HAS),...two],swap(['1','2'],['100']),{plan:{pk}});assert.equal(go(29).theirs.lim[1].players,30);assert.deepEqual(go(29).theirs.stop,[]);assert.match(go(30).theirs.stop.join(),/31 players for 2027/);assert.deepEqual(go(30).mine.stop,[]);
});
test('trade: what one team gains in 2027 room the other gives up, less nothing and to the dollar',()=>{
 const people=[['1',deal([10000,14000,3000])],['2',deal([8000,9000]),HAS]],m=swap(['1'],['2'],{cs:7000,cg:4000}),{mine,theirs}=sides(people,m),none={mine:run(people,[]),theirs:run(people,[],{f:OTHER})};
 assert.equal(mine.room[1]-none.mine.room[1],14000-9000-3000);for(const k of [1,2,3])assert.equal(mine.room[k]-none.mine.room[k]+theirs.room[k]-none.theirs.room[k],0,'season '+k);
});

// ---- the page's own add, change, take out and undo ----
class Piece{constructor(){this.children=[];this.dataset={};this.textContent='';this.isConnected=true;}append(...c){this.children.push(...c);}setAttribute(){}addEventListener(){}}
/** Runs fn with just enough of a page for desk.js to speak, then puts everything back. said(): the last thing it told the owner. */
const body=new Piece();   // the page keeps one message box for the whole visit
function onPage(fn){
 const put={document:{createElement:()=>new Piece(),createTextNode:t=>t,querySelector:()=>null,body},Node:Piece,setTimeout:()=>0,location:{hash:''}},was=Object.keys(put).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
 for(const [k,value] of Object.entries(put))Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
 try{fn(()=>body.children.at(-1)?.textContent??'');}finally{for(const [k,d] of was)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
const PEOPLE=[{id:'1',pos:'WR',type:'Vet-FAA',left:[20000,20000]},{id:'2',pos:'RB',type:'Vet-WW',left:[5000],got:{kind:'blindBid',on:'2026-12-09T09:00:00-05:00'}},{id:'5',pos:'WR',type:'Vet-FAA',left:[9000]},{id:'7',pos:'WR',type:'Vet-FAA',left:[12000,12000],fid:OTHER}];
const desk=fn=>onPage(said=>{const s=league(PEOPLE),d=openDesk(s,officeTeam(s,MINE));d.change(()=>d.book.setMoves([]));const list=()=>d.x.items.map(i=>[i.m.k,i.ok]);fn({d,said,list,plan:()=>d.book.plan.moves.map(m=>m.k)});});
test('desk: a move that can’t go with the one already there takes its place, and says which came out',()=>desk(({d,said,plan})=>{
 d.toggle(tag('5'));assert.deepEqual(plan(),['tag']);d.toggle(cut('5','now'));assert.deepEqual(plan(),['cut']);assert.match(said(),/^Tag.* taken out, because it can’t go with this\./);
 d.undo();assert.deepEqual(plan(),['tag']);d.redo();assert.deepEqual(plan(),['cut']);
}));
test('desk: a move the rules refuse is not added, and says why',()=>desk(({d,said,plan})=>{d.toggle(ext('5'));assert.deepEqual(plan(),[]);assert.ok(said().length>10,said());d.toggle(rs('1',20000));assert.deepEqual(plan(),[]);assert.match(said(),/two years left/);}));
test('desk: take out the move another one needs, and the other stays listed, not counted, with the reason; undo brings both back',()=>desk(({d,list,plan})=>{
 const before=d.x.room[1];d.toggle(ext('2',2));d.toggle(rs('2',20000,30000));assert.deepEqual(list(),[['ext',true],['rs',true]]);const both=structuredClone(d.x.room);
 d.takeOut(0);assert.deepEqual(list(),[['rs',false]]);assert.match(d.x.items[0].why,/two years left/);assert.deepEqual(d.x.room[1],before,'a move that isn’t counted changes no room');
 d.undo();assert.deepEqual(plan(),['ext','rs']);assert.deepEqual(d.x.room,both);d.undo();d.undo();assert.deepEqual(plan(),[]);assert.deepEqual(d.x.room[1],before);
}));
test('desk: a trade that needs an extension first stays listed and not counted when the extension goes',()=>desk(({d,list})=>{
 d.toggle(ext('2'));d.change(()=>d.book.edit((_,p)=>p.moves.push(swap(['2'],['7']))));assert.deepEqual(list(),[['ext',true],['trade',true]]);
 d.takeOut(0);assert.deepEqual(list(),[['trade',false]]);assert.match(d.x.items[0].why,/Extend or tag first in this plan/);
}));

test('desk: changing an extension keeps its place, so the restructure that needs it still counts',()=>desk(({d,said,list,plan})=>{
 d.toggle(ext('2',2));d.toggle(rs('2',20000,30000));d.toggle(ext('2',2,20000));assert.deepEqual(plan(),['ext','rs']);assert.equal(d.x.items[0].m.first,20000);assert.equal(list()[0][1],true);
 d.change(()=>d.book.setMoves([]));d.toggle(ext('2'));d.change(()=>d.book.edit((_,p)=>p.moves.push(swap(['2'],['7']))));d.toggle(ext('2',2));assert.deepEqual(list(),[['ext',true],['trade',true]]);assert.doesNotMatch(said(),/no longer counts/);
}));
test('desk: a move that stops counting is named, with the reason, whatever caused it',()=>desk(({d,said,list})=>{
 const both=()=>{d.change(()=>d.book.setMoves([]));d.toggle(ext('2',2));d.toggle(rs('2',20000,30000));};
 both();d.toggle(ext('2',1));assert.deepEqual(list(),[['ext',true],['rs',false]]);assert.match(said(),/Player 2: Restructure, .* no longer counts\. It takes at least two years left/);
 both();d.takeOut(0);assert.match(said(),/^Taken out\..*Player 2: Restructure.*no longer counts\./);
 both();d.toggle(ext('2',2));assert.match(said(),/out of the plan\..*Restructure.*no longer counts/);
 d.undo();assert.doesNotMatch(said(),/no longer counts/);d.redo();assert.match(said(),/^Done again\..*no longer counts/);
 d.change(()=>d.book.setMoves([]));d.toggle(ext('2'));d.change(()=>d.book.edit((_,p)=>p.moves.push(swap(['2'],['7']))));d.takeOut(0);assert.match(said(),/Trade with .* no longer counts\. Player 2’s contract ends this season/);
}));
test('desk: opening another plan is not a change to this one',()=>desk(({d,said})=>{
 d.toggle(ext('2',2));const first=d.book.plan.id;d.change(()=>d.book.add(),'Started.');assert.equal(said(),'Started.');d.change(()=>d.book.open(first),'Open.');assert.equal(said(),'Open.');
}));
test('Add to Cap Plan: says what it replaced, keeps the place, and says when the move doesn’t count',()=>desk(({d,plan})=>{
 const put=m=>plansFor(d.team).put(m),again=()=>{d.change(()=>d.book.setMoves([]));};
 assert.match(put({id:'5',kind:'tag'}),/^Added to your plan\. See Cap Plan\./);assert.match(put({id:'5',kind:'cut'}),/^Added to your plan in place of: Tag, .*See Cap Plan/);assert.deepEqual(plan(),['cut']);assert.match(put({id:'5',kind:'cut'}),/^Already in your plan/);
 again();put({id:'2',kind:'extend',years:2});d.toggle(rs('2',20000,30000));const said=put({id:'2',kind:'extend',years:1});assert.deepEqual(plan(),['ext','rs']);assert.match(said,/in place of: Extend two years/);assert.match(said,/Player 2: Restructure.*no longer counts/);
 again();assert.match(put({id:'1',kind:'tag'}),/^Added to your plan, but it isn’t counted\. /);assert.match(put({kind:'nonsense'}),/couldn’t be added/);
}));
