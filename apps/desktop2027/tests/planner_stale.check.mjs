// A saved scenario opened after the league moved on. It must say what no longer fits, in words, and never quietly apply or drop anything. The saved copy itself is
// never changed. Made-up players only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,known,LIM} from '../src/data/planner.js';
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
 const s=saved();s.lim.loaded=4;assert.match(make(world(TEAM())).recheck(s).found.map(f=>f.x).join(),/The loaded contract limit was 4\. Now 5/);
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

// ---- a limit passed since the save ----
const loadedTeam=(n,o={})=>[...Array.from({length:n},(_,i)=>[String(100+i),deal([8000,12000],{ld:1})]),['3',deal([10000,10000,10000])],...(o.extra??[])];
const again=(team,change,moves)=>{const s=make(world(team)).capture({moves}),D=world(team);change(D);return {s,c:make(D).recheck(s)};},lines=r=>r.c.found.map(f=>f.x).join(' | ');
test('stale: a limit the plan passes now is reported: mid-year deals used since',()=>{
 const team=[['1',deal([7000],{cs:'Vet-WW',mym:1}),{win:[['mym',NOW+864e5,null]]}]],r=again(team,D=>{D.used.mym[MINE]=4;},[{k:'mym',id:'1',years:2}]);assert.deepEqual(r.s.res.stop,[]);assert.match(lines(r),/5 mid-year deals this season\. A team gets 4/);
 const D=world(team);D.used.mym[MINE]=3;assert.deepEqual(make(D).recheck(r.s).found,[],'four is allowed');
});
test('stale: a limit the plan passes now is reported: a contract became loaded, or a three-year deal was signed',()=>{
 const r=again(loadedTeam(4,{extra:[['5',deal([10000,10000])]]}),D=>{D.x['5'].ld=1;},[rs('3',8000,12000)]);assert.deepEqual(r.s.res.stop,[]);assert.match(lines(r),/6 loaded contracts in 2027\. The most allowed is 5/);
 const six=Array.from({length:6},(_,i)=>[String(200+i),deal([3000,3000,3000])]),none=again([...six,['5',deal([3000,3000])]],D=>{D.x['5']=deal([3000,3000,3000]);},[]);
 assert.match(lines(none),/The team has 7 three-year contracts in 2026.*The most allowed is 6/,'even when no move in the plan caused it');
});
test('stale: 2026 room that changed is reported, and so is a season now over the cap',()=>{
 const team=[['9',deal([3000,3000],{rk:1,cs:'Rookie-Draft'}),{st:'TAXI_SQUAD'}]],r=again(team,D=>{D.room[MINE]=1000;},[{k:'up',id:'9'}]);
 assert.match(lines(r),/2026 room was \$200,000\. Now \$1,000/);assert.match(lines(r),/2026 is \$2,000 over the cap after Player 9/);
 const D=world(team);D.room[MINE]=null;assert.match(make(D).recheck(r.s).found.map(f=>f.x).join(),/2026 room was \$200,000\. Now not known/);
});
test('stale: more than ten on taxi, too many or too few players since the save are reported',()=>{
 const taxi=n=>Array.from({length:n},(_,i)=>[String(300+i),deal([2000,2000],{rk:1,cs:'Rookie-Draft'}),{st:'TAXI_SQUAD',pos:'LB'}]);
 const s=make(world(taxi(10))).capture({moves:[]});assert.match(make(world(taxi(11))).recheck(s).found.map(f=>f.x).join(' | '),/11 on the taxi squad/);
 const small=make(world([],{filler:26})),big=make(world([],{filler:31})),even=make(world([])).capture({moves:[]});
 assert.match(small.recheck(even).found.map(f=>f.x).join(' | '),/The team has 26 on the active roster this season.*needs 27/);assert.match(big.recheck(even).found.map(f=>f.x).join(' | '),/The team has 31 on the active roster this season.*most allowed is 30/);
});
test('stale: a limit already passed when it was saved is not news',()=>{
 const team=loadedTeam(5),r=again(team,()=>{},[rs('3',8000,12000)]);assert.match(r.s.res.stop.join(),/6 loaded contracts/);assert.deepEqual(r.c.found,[]);
});

// ---- a saved scenario that is damaged ----
const PARTS={moves:/its moves/,pk:/what its picks cost/,buys:/auction spending/,cap:/cap limits it assumed/,team:/the roster/,other:/other teams’ players/,held:/the draft picks/,lim:/the limits/,booked:/penalties already charged/,room:/2026 room/,res:/what it came to/};
test('stale: a damaged scenario never throws, says which part is missing, and is not compared',()=>{
 for(const [part,said] of Object.entries(PARTS))for(const bad of [undefined,...(['booked','room'].includes(part)?[]:[null,7,'x'])]){
  const s=saved(),p=make(world(TEAM()));if(bad===undefined)delete s[part];else s[part]=bad;const kept=structuredClone(s),c=p.recheck(s);
  assert.equal(c.res,null,part+': nothing is worked out from a part that is gone');assert.deepEqual(c.found,[]);assert.match(c.gaps.join(' | '),said);assert.deepEqual(s,kept);
 }
 for(const s of [null,undefined,7,{}])assert.ok(make(world(TEAM())).recheck(s).gaps.length>0);
 const whole=make(world(TEAM())).recheck(saved());assert.deepEqual(whole.gaps,[]);assert.ok(whole.res);
});
test('stale: a damaged piece inside a part is found too',()=>{
 const p=make(world(TEAM())),hurt=fn=>{const s=saved([...MOVES,swap(['3'],['4'])]);fn(s);const c=p.recheck(s);assert.equal(c.res,null);return c.gaps.join(' | ');};
 assert.match(hurt(s=>{s.team['1']=null;}),/the roster/);assert.match(hurt(s=>{delete s.team['1'].y;}),/the roster/);assert.match(hurt(s=>{s.moves[1]=null;}),/its moves/);assert.match(hurt(s=>{delete s.moves[3].out;}),/its moves/);
 assert.match(hurt(s=>{s.res.items.pop();}),/what it came to/);assert.match(hurt(s=>{s.buys=[null];}),/auction spending/);assert.match(hurt(s=>{s.other['4']={fid:OTHER};}),/other teams’ players/);assert.match(hurt(s=>{delete s.res.lim;}),/what it came to/);
});
test('stale: one limit that wasn’t kept is named, never “undefined”, and the rest is still compared',()=>{
 for(const key of ['loaded','three','mym','restructures','tags','min','max','taxi','cap','floor','qb']){
  const s=saved();delete s.lim[key];const D=world(TEAM());D.booked[MINE]=4000;const c=make(D).recheck(s),all=[...c.gaps,...c.found.map(f=>f.x)].join(' | ');
  assert.equal(c.gaps.length,1,key);assert.match(c.gaps[0],/wasn’t kept/);assert.doesNotMatch(all,/undefined|null|NaN/);assert.match(all,/Now \$4,000/);assert.ok(c.res);
 }
 assert.ok(LIM.loaded);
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

test('stale: anything left out or changed when plans are read back is said, by plan',()=>{
 const good={k:'cut',id:'2'},keep=o=>open(new Map([[KEY,JSON.stringify({v:1,cur:'a',list:[{id:'a',n:'Spring',moves:[good],pk:{},buys:[],cap:{},...o}],saved:[],checks:[]})]]));
 assert.deepEqual(keep({}).lost,[]);
 const said=(o,text)=>{const b=keep(o);assert.match(b.lost.join(' | '),text);assert.match(b.lost.join(),/“Spring”/);return b;};
 assert.deepEqual(said({moves:[good,{k:'ext',id:'1',years:9},{k:'send',id:'1'}]},/2 moves/).plan.moves,[good]);said({moves:'all'},/moves/);
 const four=said({buys:[{id:'b',pos:'WR',amt:5000,years:4}]},/5,000.*one year/);assert.equal(four.plan.buys[0].years,1);
 said({buys:[{id:'b',pos:'WR',amt:'x',years:1}]},/1 planned auction buy/);said({pk:{'nonsense':{slot:1}}},/1 draft pick/);said({cap:{2028:-5}},/1 cap limit/);
 assert.match(open(new Map([[KEY,'7']])).lost.join(),/couldn’t be read/);assert.match(open(new Map([[KEY,JSON.stringify({v:1,cur:'a',list:[{id:'a',n:'A',moves:[]}],saved:[{snap:null}]})]])).lost.join(),/1 saved scenario/);
 const many=Array.from({length:61},(_,i)=>({k:'cut',id:String(i+1)}));assert.equal(said({moves:many},/1 move /).plan.moves.length,60);
 assert.deepEqual(open(new Map()).lost,[],'a first visit has lost nothing');
});
test('stale: plans the browser holds but can’t read at all are not passed off as a first visit',()=>{
 const b=planBook(createStore({[KEY]:1,getItem:k=>k===KEY?'{':null,setItem:()=>{},removeItem:()=>{}}),MINE,2027);assert.match(b.lost.join(),/saved plans couldn’t be read/);
});
test('stale: “Got it” clears the note for good, and an edit that drops something says so too',()=>{
 const kept=new Map([[KEY,JSON.stringify({v:1,cur:'a',list:[{id:'a',n:'A',moves:[{k:'no'}]}],saved:[]})]]),b=open(kept);assert.equal(b.lost.length,1);b.seenLost();assert.deepEqual(b.lost,[]);assert.deepEqual(open(kept).lost,[]);
 b.edit((_,p)=>{p.buys.push({id:'z',pos:'',amt:9e9,years:1});});assert.match(b.lost.join(),/1 planned auction buy/);
});
