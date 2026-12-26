// What must hold for any team and any plan, over many made-up teams. Every team comes from a numbered seed, and a failure prints it: run that seed alone with
// PLANNER_SEED=123 node --test tests/planner_properties.check.mjs. The sums are worked out again here from the contracts, not with the planner's own arithmetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,known,lo,hi,pickKey,CAP} from '../src/data/planner.js';
import {planBook} from '../src/data/plans.js';
import {createStore} from '../src/core/store.js';
import {deal,dice,world,NOW,MINE,OTHER} from './lib/planner_world.mjs';

const TEAMS=400,ONLY=process.env.PLANNER_SEED,seeds=ONLY?[Number(ONLY)]:Array.from({length:TEAMS},(_,i)=>20270000+i);
/** Runs a check for every seed. The seed and the plan are in the message of whatever fails. */
const each=fn=>{for(const seed of seeds){let made;try{made=team(seed);fn(made,seed);}catch(e){throw new Error(`seed ${seed}: ${e.message}\nmoves: ${JSON.stringify(made?.moves)}`,{cause:e});}}};
const WINDOWS=[['mym',NOW+5*864e5,null],['extend',NOW+19*864e5,null]],round=v=>v*1000;
/** One made-up team: 6 to 20 contracts of every kind, another team to trade with, and a plan of up to nine moves. hidden: some amounts nobody knows. */
function team(seed,{hidden=false}={}){
 const d=dice(seed),extra=[],kinds={},money=(a,b)=>round(d.int(a,b));
 for(let i=1,n=d.int(6,20);i<=n;i++){
  const id=String(i),left=d.int(1,3),pos=d.pick(['QB','RB','WR','TE','LB','DB','DL','PK']),base=money(1,30),rookie=d.chance(0.25),taxi=rookie&&d.chance(0.5),mine=d.chance(0.8);
  const y=rookie||d.chance(0.6)?Array(left).fill(base):Array.from({length:left},()=>money(1,30)),loaded=!rookie&&new Set(y).size>1;
  const c=deal(y,{ld:loaded?1:0,rk:rookie?1:0,cs:rookie?'Rookie-Draft':'Vet-FAA',cut:d.int(0,30000),end:d.int(0,25000),e1:base+10000,e2:base+20000,tg:left===1&&!taxi?{p:base+4000,al:0,s:['QB','RB','WR','TE'].includes(pos)?'offense':'defense'}:null});
  if(rookie&&left===2)c.op=base+5000;
  if(!rookie&&left===1)c.mym=1;
  extra.push([id,c,{pos,fid:mine?MINE:OTHER,st:taxi?'TAXI_SQUAD':d.chance(0.1)?'INJURED_RESERVE':'ROSTER',win:rookie||left>1?[]:WINDOWS}]);kinds[id]={left,rookie,taxi,mine};
 }
 const D=world(extra,{filler:d.int(20,28)});
 D.booked[MINE]=d.int(0,20000);D.picks=[1,2,3,4,5].filter(()=>d.chance(0.7)).map(r=>({y:2027,r,o:MINE,h:MINE}));
 const moves=[],ids=d.shuffle(Object.keys(kinds)),pk={};
 for(const id of ids.slice(0,8)){
  const {left,rookie,taxi,mine}=kinds[id];if(!mine)continue;
  const from=D.x[id].y.slice(1),t=from.reduce((a,b)=>a+b,0),least=Math.max(1000,Math.ceil(t/5000)*1000),can=['now'];
  if(left>1)can.push('end');if(left<3&&!taxi)can.push('ext');if(left===1&&!taxi)can.push('tag');if(left===1&&!rookie)can.push('mym');if(rookie&&left===2)can.push('opt');if(taxi)can.push('up');if(!rookie&&left===3&&from[0]!==least)can.push('rs');
  const kind=d.pick(can);
  if(kind==='now'||kind==='end')moves.push({k:'cut',id,at:kind});else if(kind==='ext')moves.push({k:'ext',id,years:d.int(1,2)});else if(kind==='mym')moves.push({k:'mym',id,years:d.int(2,3)});
  else if(kind==='rs')moves.push({k:'rs',id,to:[least,t-least]});else moves.push({k:kind,id});
 }
 // sometimes a trade, with players no other move touches and no more salary than half of what goes each way
 const free=(side,used)=>ids.filter(id=>kinds[id].mine===side&&kinds[id].left>1&&!used.includes(id)),out=free(true,moves.map(m=>m.id)).slice(0,d.int(1,2)),get=free(false,[]).slice(0,d.int(1,2));
 if(out.length&&get.length&&d.chance(0.6)){
  const most=list=>Math.floor(Math.min(...[0,1].map(k=>list.filter(id=>!kinds[id].taxi).reduce((a,id)=>a+D.x[id].y[k],0)))/2000);   // inside the limit whichever season it counts in
  moves.splice(d.int(0,moves.length),0,{k:'trade',tid:'t',fid:OTHER,out,in:get,po:[],pi:[],cs:round(d.int(0,most(out))),cg:round(d.int(0,most(get)))});
 }
 for(const p of D.picks)if(d.chance(0.8))pk[pickKey(p)]=p.r===1?{slot:d.int(1,12)}:{taxi:d.chance(0.5)};
 pk['2027-6-0001']={taxi:d.chance(0.5)};
 const buys=d.chance(0.4)?[{amt:money(1,20),years:d.int(1,3),pos:'WR'}]:[];
 if(hidden)hide(D,d,ids.filter(id=>kinds[id].mine));
 return {D,plan:{moves,pk,buys},moves,d};
}
/** Takes away between one and three things a real page may not know. */
function hide(D,d,mine){
 for(let i=d.int(1,3);i>0;i--){
  const what=d.pick(['booked','partly','contract']),id=d.pick(mine.length?mine:['none']);
  if(what==='booked')D.booked[MINE]=null;
  else if(what==='partly'){if(known(D.booked[MINE]))D.booked[MINE]=[D.booked[MINE],null];}
  else if(D.x[id]&&D.players.find(p=>p.id===id).st!=='TAXI_SQUAD')delete D.x[id];
  else{D.booked[MINE]=null;}
 }
}

/** The books kept by hand: what each contract pays in 2027 to 2029 after the plan, and the charges, straight from the rules. */
function byHand({D,moves}){
 const pays=new Map(),charges={now:0};
 for(const p of D.players)if(p.fid===MINE)pays.set(p.id,{y:[...D.x[p.id].y],taxi:p.st==='TAXI_SQUAD'});
 for(const m of moves){
  if(m.k==='trade'){m.out.forEach(id=>pays.delete(id));m.in.forEach(id=>pays.set(id,{y:[...D.x[id].y],taxi:false}));if(D.afterSeason?.counts==='next')charges.now+=m.cs-m.cg;continue;}
  const c=pays.get(m.id),x=D.x[m.id];
  if(m.k==='cut'){pays.delete(m.id);charges.now+=m.at==='end'?x.end:x.cut;}
  if(m.k==='ext')c.y.push(...Array(m.years).fill(x['e'+m.years]));
  if(m.k==='tag')c.y[1]=x.tg.p;
  if(m.k==='mym')while(c.y.length<m.years)c.y.push(c.y[0]);
  if(m.k==='opt')c.y.push(x.op);
  if(m.k==='up')c.taxi=false;
  if(m.k==='rs')c.y=[c.y[0],...m.to];
 }
 return [1,2,3].map(k=>{let left=CAP;for(const c of pays.values())if(!c.taxi)left-=c.y[k]===undefined?0:c.y[k];return k===1?left-charges.now-D.booked[MINE]:left;});
}
const COST={1:null,2:5000,3:2000,4:2000,5:2000,6:1000},slotCost=n=>Math.max(5000,16000-n*1000);

test('property: 2027 to 2029 room equals the cap less every salary, charge, pick and buy, to the dollar',()=>{
 let moves=0;const kinds=new Set();
 each(t=>{t.moves.forEach(m=>kinds.add(m.k));
  const r=make(t.D).evaluate(t.plan);assert.deepEqual(r.blocked.map(i=>i.why),[],'every made-up move should be allowed');moves+=r.items.length;
  assert.deepEqual(r.room.slice(1),byHand(t));
  const later={...t,D:{...t.D,afterSeason:{counts:'next'}}};assert.deepEqual(make(later.D).evaluate(t.plan).room.slice(1),byHand(later),'counted next season');
  // what is left after the picks and planned buys, where every pick has been decided
  if(r.picks.every(p=>p.r===1?p.slot:p.taxi!==null)){
   const picks=r.picks.reduce((a,p)=>a+(p.r===1?slotCost(p.slot):p.taxi?0:COST[p.r]),0),buy=k=>t.plan.buys.filter(b=>b.years>=k).reduce((a,b)=>a+b.amt,0);
   assert.deepEqual(r.after.slice(1),[1,2,3].map(k=>r.room[k]-picks-buy(k)));
  }
 });
 if(!ONLY){assert.ok(moves>TEAMS,'only '+moves+' moves were tried');assert.deepEqual([...kinds].sort(),['cut','ext','mym','opt','rs','tag','trade','up']);}
});
test('property: the lines of the cap table add up: before, plus salary off, less salary added, penalties and charges, is the room shown',()=>{
 each(t=>{
  const r=make(t.D).evaluate(t.plan);
  for(const k of [1,2,3])assert.equal(r.caps[k]-r.base[k]+r.off[k]-r.added[k]-r.cash[k]-(k===1?r.pen[1]+r.booked[1]:0),r.room[k],'season '+k);
  // each move's own change, one after another, walks from the empty plan's room to the final one
  const none=make(t.D).evaluate({moves:[]});for(const k of [0,1,2,3])assert.equal(none.room[k]+r.items.reduce((a,i)=>a+i.d[k],0),r.room[k],'season '+k);
 });
});
test('property: moves on different players come to the same totals in any order',()=>{
 each(t=>{
  const p=make(t.D),a=p.evaluate(t.plan),b=p.evaluate({...t.plan,moves:t.d.shuffle(t.moves)});
  for(const key of ['room','after','pen','off','added','lim','tags','mym','rs','rook','n','fill'])assert.deepEqual(b[key],a[key],key);
  const settled=r=>r.stop.filter(s=>!/when it’s signed|when that move is made|over the cap after/.test(s)).sort();   // those three are about the order, and say so
  if(![...a.stop,...b.stop].some(s=>/when it’s signed|when that move is made/.test(s)))assert.deepEqual(settled(b),settled(a));
 });
});
test('property: a plan is only read, and the same plan always comes to the same answer',()=>{
 each(t=>{const D=structuredClone(t.D),plan=structuredClone(t.plan),p=make(t.D),{state:a,...x}=p.evaluate(t.plan),{state:b,...y}=p.evaluate(t.plan);assert.deepEqual(x,y);assert.deepEqual(t.D,D);assert.deepEqual(t.plan,plan);assert.deepEqual([...a],[...b]);});
});
test('property: taking the last move out gives exactly the plan as it was before that move',()=>{
 each(t=>{const p=make(t.D),rest={...t.plan,moves:t.moves.slice(0,-1)},{state:_,...before}=p.evaluate(rest);p.evaluate(t.plan);const {state:__,...after}=p.evaluate(rest);assert.deepEqual(after,before);});
});
test('property: no 2027 figure is shown as exact when a part of it isn’t known, and the most it says is never short of the truth',()=>{
 for(const seed of seeds){
  const t=team(seed,{hidden:true}),full=team(seed),moves=t.moves.filter(m=>(m.k==='trade'?[...m.out,...m.in]:[m.id]).every(id=>t.D.x[id])),r=make(t.D).evaluate({...t.plan,moves}),truth=make(full.D).evaluate({...full.plan,moves}),where='seed '+seed;
  assert.equal(known(r.room[1]),false,where+': room '+JSON.stringify(r.room[1]));assert.equal(known(r.after[1]),false,where);assert.equal(lo(r.room[1]),null,where+': no least when a part has no upper limit');
  assert.ok(hi(r.room[1])>=truth.room[1],`${where}: says at most ${hi(r.room[1])}, but it is ${truth.room[1]}`);
 }
});
test('property: a price nobody knows makes that move’s season a range, never $0',()=>{
 let tried=0;
 each(t=>{
  for(const m of t.moves.filter(m=>m.k==='cut'||m.k==='tag')){
   const D=structuredClone(t.D),x=D.x[m.id];if(m.k==='tag')x.tg.p=null;else x[m.at==='end'?'end':'cut']=null;
   const r=make(D).evaluate({moves:[m]});assert.equal(r.items[0].ok,true);assert.equal(known(r.room[1]),false);assert.equal(lo(r.room[1]),null);assert.ok(r.warn.length,'it says what isn’t known');tried++;
  }
  for(const m of t.moves.filter(m=>m.k==='ext')){const D=structuredClone(t.D);D.x[m.id]['e'+m.years]=null;const i=make(D).evaluate({moves:[m]}).items[0];assert.deepEqual([i.ok,i.kind],[false,'unknown']);tried++;}
 });
 if(!ONLY)assert.ok(tried>TEAMS/2);
});

// ---- undo and redo ----
const memory=()=>{const kept=new Map();return {kept,getItem:k=>kept.get(k)??null,setItem:(k,v)=>{kept.set(k,String(v));},removeItem:k=>{kept.delete(k);}};};
const look=b=>structuredClone({plans:b.plans,cur:b.plan.id,saved:b.saved});
test('property: undo all the way gives exactly the start, and redo all the way gives exactly the end',()=>{
 each(({D,moves,d},seed)=>{
  const storage=memory(),b=planBook(createStore(storage),MINE,2027),steps=[look(b)],p=make(D);
  const todo=[()=>b.setMoves(d.shuffle(moves).slice(0,d.int(0,moves.length))),()=>b.add(d.chance(0.5)?b.plan:null,'Plan '+d.int(1,99)),()=>b.remove(),()=>b.rename('Name '+d.int(1,1e6)),
   ()=>b.edit((_,x)=>{x.buys.push({id:'b'+d.int(1,1e6),pos:'WR',amt:round(d.int(1,20)),years:d.int(1,3)});}),()=>b.edit((_,x)=>{x.pk['2027-2-0001']={taxi:d.chance(0.5)};}),()=>b.edit((_,x)=>{x.cap['2028']=310000+d.int(0,9)*1000;}),
   ()=>b.keep('Saved',{snap:p.capture(b.plan),txt:'',pk:{},at:1})];
  for(let i=d.int(4,12);i>0;i--){const was=JSON.stringify(look(b));d.pick(todo)();if(JSON.stringify(look(b))!==was)steps.push(look(b));}
  const back=[look(b)];while(b.undo())back.push(look(b));
  assert.deepEqual(look(b),steps[0],'the start');assert.equal(b.canUndo,false);
  const same=list=>list.filter((x,i)=>!i||JSON.stringify(x)!==JSON.stringify(list[i-1]));
  assert.deepEqual(same(back).reverse(),steps,'every step on the way back');
  while(b.redo());assert.deepEqual(look(b),steps.at(-1),'the end');assert.equal(b.canRedo,false);
  assert.deepEqual(look(planBook(createStore(storage),MINE,2027)),steps.at(-1),'and still there on the next visit, seed '+seed);
 });
});
test('undo gives back the same room, and a new change after an undo ends what could be done again',()=>{
 each(({D,moves})=>{
  if(moves.length<2)return;
  const b=planBook(createStore(memory()),MINE,2027),p=make(D),room=()=>p.evaluate(b.plan).room;
  b.setMoves(moves.slice(0,1));const one=room();b.setMoves(moves);const all=room();
  b.undo();assert.deepEqual(room(),one);b.redo();assert.deepEqual(room(),all);b.undo();b.setMoves([]);assert.equal(b.canRedo,false);b.undo();assert.deepEqual(room(),one);
 });
});
