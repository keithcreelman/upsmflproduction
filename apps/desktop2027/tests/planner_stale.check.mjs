// A saved scenario opened after the league moved on. It must say what no longer fits, in words, and never quietly apply or drop anything. The saved copy itself is
// never changed. Made-up players only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,known} from '../src/data/planner.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {planBook,fromOlder} from '../src/data/plans.js';
import {createStore} from '../src/core/store.js';
import {deal,dice,league,world,at,MINE,OTHER,NOW,OPENS} from './lib/planner_world.mjs';

const ext=(id,years=1)=>({k:'ext',id,years}),cut=(id,when='end')=>({k:'cut',id,at:when}),rs=(id,...to)=>({k:'rs',id,to}),swap=(out,get)=>({k:'trade',tid:'t',fid:OTHER,out,in:get,po:[],pi:[],cs:0,cg:0});
const WINDOW=[['extend',at('2027-01-03T09:00:00-05:00'),null]];
const TEAM=()=>[['1',deal([17000],{e1:27000,e2:37000}),{win:WINDOW}],['2',deal([10000,10000],{end:5000})],['3',deal([10000,10000,10000])],['4',deal([6000,6000]),{fid:OTHER}]];
const MOVES=[ext('1'),cut('2'),rs('3',8000,12000)],now=(D,id)=>D.players.find(p=>p.id===id);
const saved=(moves=MOVES)=>make(world(TEAM())).capture({moves});
/** Saves a scenario, changes the league, and checks it again. */
function later(change,{moves=MOVES,when=NOW}={}){
 const s=saved(moves),before=structuredClone(s),D=world(TEAM());change(D);const c=make(D).recheck(s,{now:when});
 assert.deepEqual(s,before,'the saved copy is only read');assert.deepEqual(c.res.items.map(i=>i.m),moves,'every move is still listed, in its place');
 return {s,c,said:c.found.map(f=>f.x).join(' | '),item:i=>c.res.items[i]};
}
const leavesOut=(r,i,pattern)=>{assert.equal(r.item(i).ok,false);assert.equal(r.item(i).d,null,'a move that no longer fits changes no room');assert.match(r.item(i).why,pattern);};

test('stale: nothing changed, nothing said, and the same result',()=>{const r=later(()=>{});assert.deepEqual(r.c.found,[]);assert.deepEqual(r.c.res,r.s.res);});
test('stale: the player was traded away',()=>{const r=later(D=>{now(D,'1').fid=OTHER;});leavesOut(r,0,/Now with Away Team/);assert.match(r.said,/Player 1 is no longer on your roster\. Now with Away Team/);assert.equal(r.c.res.room[1],300000-5000-8000);});
test('stale: the player was cut',()=>{const r=later(D=>{now(D,'1').fid=null;});leavesOut(r,0,/Not on your roster anymore/);assert.match(r.said,/Player 1 is no longer on your roster/);});
test('stale: the player was already extended, so the plan can’t extend again and says the contract changed',()=>{
 const r=later(D=>{D.x['1']=deal([17000,27000],{term:2,cs:'Vet-Ext1',e1:37000,e2:47000});});assert.match(r.said,/Player 1’s contract changed\. Then: \$17,000 in 2026\. Now: \$17,000 in 2026, \$27,000 in 2027/);assert.match(r.said,/A one-year extension was \$27,000\. Now \$37,000/);
 const three=later(D=>{D.x['1']=deal([17000,37000,37000],{cs:'Vet-Ext2'});});leavesOut(three,0,/last contract year/);assert.match(three.said,/contract changed/);
});
test('stale: the player moved to injured reserve, or back',()=>{
 const r=later(D=>{now(D,'2').st='INJURED_RESERVE';});assert.equal(r.said,'Player 2 moved from the active roster to injured reserve.');assert.equal(r.c.res.lim[0].players,r.s.res.lim[0].players-1,'off the active count');
 const D=world(TEAM());now(D,'2').st='INJURED_RESERVE';const back=make(world(TEAM())).recheck(make(D).capture({moves:MOVES}));assert.equal(back.found[0].x,'Player 2 moved from injured reserve to the active roster.');
});
test('stale: the salary changed',()=>{
 const r=later(D=>{D.x['3'].y=[10000,15000,10000];});assert.match(r.said,/Player 3’s contract changed.*\$15,000 in 2027/);leavesOut(r,2,/still add up to \$25,000/);assert.equal(r.c.res.room[1],300000-27000-5000-15000);
});
test('stale: a price the plan used changed, or isn’t known now',()=>{
 assert.match(later(D=>{D.x['2'].end=6000;}).said,/The cost of a cut after the season was \$5,000\. Now \$6,000/);
 const gone=later(D=>{D.x['2'].end=null;});assert.match(gone.said,/Now not known/);assert.equal(known(gone.c.res.room[1]),false,'a price nobody knows is never $0');assert.deepEqual([gone.s.res.pen[1],gone.c.res.pen[1]],[5000,[0,null]]);
 const ext1=later(D=>{D.x['1'].e1=null;});leavesOut(ext1,0,/price for this isn’t known/);assert.match(ext1.said,/price for this isn’t known/);
});
test('stale: a window closed',()=>{const r=later(()=>{},{when:at('2027-01-04T09:00:00-05:00')});leavesOut(r,0,/extension window closed/);assert.deepEqual(r.c.found.map(f=>f.t),['window']);});
test('stale: charges, picks and limits changed',()=>{
 const r=later(D=>{D.booked[MINE]=4000;D.picks=[{y:2027,r:2,o:MINE,h:MINE}];});assert.match(r.said,/already charged to 2027 were \$0\. Now \$4,000/);assert.match(r.said,/1 more 2027 pick/);
 const s=saved();s.lim.loaded=4;assert.match(make(world(TEAM())).recheck(s).found.map(f=>f.x).join(),/The most loaded contracts was 4\. Now 5/);
});
test('stale: the other team’s player in a saved trade was traded, cut or re-signed',()=>{
 const trade=[swap(['3'],['4'])],to=change=>later(change,{moves:trade});
 for(const f of ['0003',null]){const r=to(D=>{now(D,'4').fid=f;});leavesOut(r,0,/Player 4 isn’t with Away Team anymore/);assert.match(r.said,/Player 4 is now with/);}
 const r=to(D=>{D.x['4'].y=[6000,9000];});assert.match(r.said,/Player 4’s contract changed/);assert.equal(r.c.res.room[1],300000-10000-9000,'today’s salary, not the saved one');
});
test('stale: a player nobody has heard of is left out, listed and explained',()=>{
 const r=make(world(TEAM())).evaluate({moves:[ext('7777777'),cut('2')]});assert.deepEqual(r.items.map(i=>[i.ok,i.kind]),[[false,'gone'],[true,undefined]]);assert.match(r.blocked[0].why,/Not on your roster/);
 const c=make(world(TEAM())).recheck(make(world([...TEAM(),['7',deal([3000,3000]),{}]])).capture({moves:[cut('7')]}));assert.match(c.found.map(f=>f.x).join(' | '),/Player 7: Not on your roster anymore\..*Player 7 is no longer on your roster/);
});
test('stale: once the league data is for another season, no old contract is read into the wrong years and every saved move is refused by name',()=>{
 const s=saved(),D=plannerInputs({...league([]),season:2027},{franchiseId:MINE,now:OPENS});assert.match(D.missing[0],/data is for 2027/);
 const c=make(D).recheck(s);assert.deepEqual(c.res.items.map(i=>i.ok),[false,false,false]);for(const n of ['1','2','3'])assert.match(c.found.map(f=>f.x).join(' | '),new RegExp('Player '+n+' is no longer on your roster'));
});
test('stale: any trade, cut, new salary or new charge is found, on every made-up team',()=>{
 for(let seed=1;seed<=150;seed++){
  const d=dice(seed),team=()=>Array.from({length:8},(_,i)=>[String(i+1),deal(Array(1+(i+seed)%3).fill(1000*(2+i)),{cut:1000*i,end:500*i})]),moves=[1,2,3].map(()=>cut(String(d.int(1,8)),'now')).filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i),s=make(world(team())).capture({moves}),D=world(team());
  const id=d.pick(moves).id,what=d.pick(['traded','cut','salary','price','charges']);
  if(what==='traded')now(D,id).fid=OTHER;if(what==='cut')now(D,id).fid=null;if(what==='salary')D.x[id].y[0]+=1000;if(what==='price')D.x[id].cut+=1;if(what==='charges')D.booked[MINE]=1;
  const c=make(D).recheck(s);assert.ok(c.found.length,`seed ${seed}: ${what} was not mentioned`);if(what!=='charges')assert.ok(c.found.some(f=>f.x.includes('Player '+id)),`seed ${seed}: ${what} doesn’t name the player`);
 }
});

// ---- what the browser kept ----
const storage=kept=>({getItem:k=>kept.get(k)??null,setItem:(k,v)=>{kept.set(k,String(v));},removeItem:k=>{kept.delete(k);}}),open=(kept,season=2027)=>planBook(createStore(storage(kept)),MINE,season),KEY='ups2.f0.plans.'+MINE+'.2027';
test('stale: a plan kept from an earlier visit keeps a move that no longer fits, and shows why it isn’t counted',()=>{
 const kept=new Map();open(kept).setMoves(MOVES);const b=open(kept),D=world(TEAM());now(D,'1').fid=OTHER;const r=make(D).evaluate(b.plan);
 assert.deepEqual(b.plan.moves,MOVES);assert.deepEqual(r.items.map(i=>i.ok),[false,true,true]);assert.match(r.blocked[0].why,/Now with Away Team/);
});
test('stale: the new season starts with no plans, and last season’s are still kept',()=>{const kept=new Map();open(kept).setMoves(MOVES);assert.deepEqual(open(kept,2028).plan.moves,[]);open(kept,2028).setMoves([cut('2')]);assert.deepEqual(open(kept).plan.moves,MOVES);});
test('stale: the earlier one-plan format is carried over move for move',()=>{
 const older=[{kind:'extend',id:'1',years:2,first:9000},{kind:'restructure',id:'3',to:[8000,12000]},{kind:'cut',id:'2'},{kind:'tag',id:'5'}],want=[{k:'ext',id:'1',years:2,first:9000},{k:'rs',id:'3',to:[8000,12000]},{k:'cut',id:'2'},{k:'tag',id:'5'}];
 assert.deepEqual(fromOlder(older),want);const kept=new Map([['ups2.f0.plan.'+MINE+'.2027',JSON.stringify(older)]]);assert.deepEqual(open(kept).plan.moves,want);
});
test('stale: storage that can’t be read never becomes a move, and there is always a plan to work in',()=>{
 for(const raw of ['{','null','7','"text"','[]','{}','{"list":7}','{"list":[null,5]}','{"list":[{"moves":"all"}],"saved":[{"snap":null},{}],"checks":[1]}','{"list":[{"moves":[{"k":"cut","id":"<b>"},{"k":"ext","id":"1","years":9},{"k":"send","id":"1"}]}]}']){
  const b=open(new Map([[KEY,raw]]));assert.ok(b.plans.length>=1,raw);assert.deepEqual(b.plan.moves,[],raw);assert.deepEqual(b.saved,[],raw);
 }
});
