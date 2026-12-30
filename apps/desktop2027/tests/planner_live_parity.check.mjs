// The planner and the live review are two separate pieces of code, and stay so. Where both decide the same league rule, they are asked the same question here
// about the same made-up contracts and must give the same answer. Neither borrows the other's answer. Rule: the section of docs/league_context_v1.md.
//
//   both decide it                                             section
//   how salary may move in a restructure, and three a season   C5, C5.1
//   five loaded contracts                                      C2
//   an uneven two-year extension: 20% in each added year       C4
//   salary sent in a trade: half, and none for a taxi player   A6, G2
//   round 6 picks stay, and each side sends something          A6
//   27 players at least and 30 at most during the season       B1, B3
//   one tag a side, contract ended, never twice, not on taxi   C8
//   taxi counts nothing and injured reserve half               B2, B3
//
// Contracts run three years at most, so after they roll over two is the most a restructure can move, and that is what is tried here.
// Two equal added years are left out below: the planner takes them as an even extension, the live review sends the owner to that same option.
// Decided by one side only, so there is nothing to compare: the price of a cut, extension prices and windows, MYMs used and the league's dates (the
// live review shows the league's own answer), three-year contracts, the taxi ten, cap room for later years, and contracts that end before a trade (planner).
// DIFFERENT lists where the two disagree. It is there to be read: a line leaves it only when the commissioner's ruling is in the document and in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LIM,known,usd} from '../src/data/planner.js';
import {LIMITS} from '../src/data/restructure.js';
import {office,dice,NOW,OTHER} from './lib/planner_world.mjs';
import {liveSide} from './lib/live_side.mjs';

const K=n=>n*1000,OFFENSE=['QB','RB','WR','TE'],vet=(id,left,o={})=>({id,pos:'WR',type:'Vet-FAA',left:left.map(K),...o});
const plan=(people,moves,o={})=>office(people,{filler:o.filler??20,...o}).plan.evaluate({moves,pk:{'2027-6-0001':{taxi:true}}});
/** The planner's answer to one move that isn't stopped by a limit: true, or the reason. */
const verdict=(x,limit=/$^/)=>!x.items.at(-1).ok?x.items.at(-1).why:x.stop.find(t=>limit.test(t))??true,ok=r=>r.ok?true:r.why;
const agree=(planner,live,where)=>assert.equal(planner===true,live===true,`${where}\nplanner: ${planner}\nlive: ${live}`);
const TRADED={kind:'trade',on:'2026-11-20T12:00:00-05:00'};

test('parity: the numbers both sides use are the same',()=>{
 assert.deepEqual([LIM.loaded,LIM.restructures,LIM.min,LIM.max],[LIMITS.loaded,LIMITS.restructures,27,30]);
});
test('parity: a restructure one side allows, the other allows, and for the same reason when not (C5)',async()=>{
 const seen={yes:0,no:0},reasons=[[/whole thousands/,'thousands'],[/at least \$1,000/,'least'],[/add up to/,'total'],[/20% of the/,'share'],[/the contract now|his contract now/,'same'],[/two years left/,'years']];
 const kind=w=>w===true?'yes':reasons.find(([re])=>re.test(w))?.[1]??w;
 for(let seed=1;seed<=120;seed++){
  const d=dice(9100+seed),n=d.chance(.12)?1:2,left=[d.int(1,30),...Array.from({length:n},()=>d.int(1,40))],from=left.slice(1).map(K),total=from.reduce((a,b)=>a+b,0);let to=[...from];
  if(n>1){const least=Math.ceil(total*.2/1000)*1000,first=d.pick([least,least-1000,least+K(d.int(0,9)),from[0]+K(1)]),rest=total-first;to=[first,rest];}
  if(d.chance(.12))to=[...from];if(d.chance(.12))to[to.length-1]+=1000;if(d.chance(.08))to[0]+=500;if(d.chance(.05))to=to.slice(1);
  const people=[vet('1',left)],a=verdict(plan(people,[{k:'rs',id:'1',to}])),l=await liveSide(people,{season:2027,filler:20}),b=ok(await l.prepare('restructure',{playerId:'1',season:2027,to})),where=`seed ${seed}: ${from} to ${to}`;
  agree(a,b,where);assert.equal(kind(a),kind(b),where+`\nplanner: ${a}\nlive: ${b}`);seen[a===true?'yes':'no']++;
 }
 assert.ok(seen.yes>25&&seen.no>25,JSON.stringify(seen));
});
test('parity: a rookie or a taxi player’s contract isn’t restructured by either side (C5.1)',async()=>{
 for(const p of [vet('1',[2,2,2],{type:'Rookie-Draft',draft:{year:2026,round:2}}),vet('1',[2,2,2],{type:'Rookie-Draft',st:'TAXI_SQUAD',draft:{year:2026,round:3}})]){
  const to=[K(1),K(3)];agree(verdict(plan([p],[{k:'rs',id:'1',to}])),ok(await (await liveSide([p],{season:2027,filler:20})).prepare('restructure',{playerId:'1',season:2027,to})),p.st??'rookie');
 }
});
test('parity: the fourth restructure is stopped by both (C5.1)',async()=>{
 const people=['1','2','3','4'].map(id=>vet(id,[5,10,10])),to=[K(8),K(12)];
 for(let used=0;used<=3;used++){
  const moves=people.slice(0,used+1).map(p=>({k:'rs',id:p.id,to})),l=await liveSide(people,{season:2027,filler:20,used:{restructure:used}});
  agree(verdict(plan(people,moves),/restructures/),ok(await l.prepare('restructure',{playerId:people[used].id,season:2027,to})),`${used} used`);
 }
});
test('parity: the sixth loaded contract is stopped by both, injured reserve included (C2)',async()=>{
 const to=[K(8),K(12)];
 for(let have=0;have<=6;have++)for(const st of ['ROSTER','INJURED_RESERVE']){
  const people=[vet('1',[5,10,10]),...Array.from({length:have},(_,i)=>vet(String(100+i),[8,10,12],{type:'Vet-FAA-BL',average:K(10),st:i?undefined:st}))];
  const x=plan(people,[{k:'rs',id:'1',to}]),r=await (await liveSide(people,{season:2027,filler:20})).prepare('restructure',{playerId:'1',season:2027,to});
  agree(verdict(x,/loaded contracts/),ok(r),`${have} loaded, one on ${st}`);if(r.ok)assert.ok(r.lines.includes(`Loaded contracts: ${x.lim[1].loaded} of 5`),`planner ${x.lim[1].loaded}, live ${r.lines}`);
 }
});
test('parity: an uneven two-year extension, 20% of the two years in each (C4)',async()=>{
 const seen={yes:0,no:0};
 for(let seed=1;seed<=90;seed++){
  const d=dice(9300+seed),salary=d.int(3,40),people=[vet('1',[salary],{paid:[K(5)],got:TRADED,pos:d.pick(['WR','LB','QB'])})],w=office(people,{filler:20}),price=w.D.x['1'].e2;assert.ok(known(price));
  const both=price*2,least=Math.ceil(both*.2/1000)*1000,first=d.pick([least,least-1000,both-least,both-least+1000,K(d.int(1,both/1000)),least+500]);if(first===price)continue;
  const a=verdict(plan(people,[{k:'ext',id:'1',years:2,first}])),b=ok(await (await liveSide(people,{filler:20,extension:{id:'1',price}})).prepare('extension',{playerId:'1',years:2,nextSeason:first}));
  agree(a,b,`seed ${seed}: ${usd(first)} of ${usd(both)}`);seen[a===true?'yes':'no']++;
 }
 assert.ok(seen.yes>20&&seen.no>20,JSON.stringify(seen));
});
// the season the money counts in is a setting: this season's salaries against the league as it is now, next season's against it once contracts have rolled over
for(const [counts,season] of [['this',2026],['next',2027]])test(`parity: the salary sent in a trade is at most half, and a taxi salary doesn’t count, on ${season} salaries (A6, G2)`,async()=>{
 const seen={yes:0,no:0},k=season-2026;
 for(let seed=1;seed<=60;seed++){
  const d=dice(9500+seed),people=[],out=[],get=[];
  const side=(fid,list,from)=>{for(let i=0,n=d.int(1,3);i<n;i++){const id=String(from+i),taxi=d.chance(.3),v=d.int(1,30);people.push(taxi?vet(id,[2,2],{type:'Rookie-Draft',paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3},fid,pos:'LB'}):vet(id,[d.int(1,30),v],{fid}));list.push(id);}};
  side(undefined,out,100);side(OTHER,get,200);
  const half=list=>Math.floor(people.filter(p=>list.includes(p.id)&&!p.st).reduce((a,p)=>a+p.left[k],0)/2000),over=d.chance(.5),cs=half(out)+(over?1:0),cg=over||half(get)<1?0:half(get);
  const a=verdict(plan(people,[{k:'trade',tid:'t',fid:OTHER,out,in:get,po:[],pi:[],cs:K(cs),cg:K(cg)}],{D:{afterSeason:{counts}}})),b=ok(await (await liveSide(people,{season,filler:20})).prepare('trade_offer',{to:OTHER,give:out.map(id=>'P_'+id),get:get.map(id=>'P_'+id),capGive:cs,capGet:cg}));
  agree(a,b,`seed ${seed}: send ${cs}, get ${cg}`);seen[a===true?'yes':'no']++;
 }
 assert.ok(seen.yes>15&&seen.no>15,JSON.stringify(seen));
});
test('parity: a round 6 pick stays, and each side sends a player or a pick (A6)',async()=>{
 const people=[vet('1',[5,10]),vet('8',[6,6],{fid:OTHER})],picks=[[2],[3,OTHER]],pick=(r,f)=>`2027-${r}-${f}`,tok=(r,f)=>`FP_${f}_2027_${r}`,l=await liveSide(people,{season:2027,filler:20,picks:[[2,'0001'],[6,'0001'],[3,OTHER],[6,OTHER]]});
 for(const [name,m,args] of [['a pick for a player',{out:[],in:['8'],po:[pick(2,'0001')],pi:[]},{give:[tok(2,'0001')],get:['P_8']}],['round 6 sent',{out:[],in:['8'],po:[pick(6,'0001')],pi:[]},{give:[tok(6,'0001')],get:['P_8']}],['round 6 back',{out:['1'],in:[],po:[],pi:[pick(6,OTHER)]},{give:['P_1'],get:[tok(6,OTHER)]}],
  ['nothing sent',{out:[],in:['8'],po:[],pi:[]},{give:[],get:['P_8']}],['nothing back',{out:['1'],in:[],po:[],pi:[]},{give:['P_1'],get:[]}],['only salary back',{out:['1'],in:[],po:[],pi:[],cg:K(3)},{give:['P_1'],get:[],capGet:3}]])
  agree(verdict(plan(people,[{k:'trade',tid:'t',fid:OTHER,cs:0,cg:0,...m}],{picks})),ok(await l.prepare('trade_offer',{to:OTHER,...args})),name);
});
test('parity: during the season a cut stops at 27 players and a call-up at 30 (B1, B3)',async()=>{
 const taxi=vet('5',[2,2],{type:'Rookie-Draft',paid:[K(2)],st:'TAXI_SQUAD',pos:'LB',draft:{year:2025,round:3}}),hurt=vet('6',[9],{st:'INJURED_RESERVE'});
 for(let filler=26;filler<=31;filler++){
  const l=await liveSide([taxi,hurt],{filler,prices:{901:0,5:0,6:0}});
  for(const id of ['901','5','6'])agree(verdict(plan([taxi,hurt],[{k:'cut',id,at:'now'}],{filler}),/on the active roster this season/),ok(await l.prepare('roster_move',{playerId:id,move:'drop'})),`${filler} players, cut ${id}`);
  agree(verdict(plan([taxi,hurt],[{k:'up',id:'5'}],{filler}),/on the active roster this season/),ok(await l.prepare('roster_move',{playerId:'5',move:'from_taxi'})),`${filler} players, call-up`);
 }
});
test('parity: a cut price nobody knows is never shown as free (D1)',async()=>{
 const x=plan([],[{k:'cut',id:'901',at:'now'}],{filler:29}),l=await liveSide([],{filler:29,prices:{901:null}});assert.match((await l.prepare('roster_move',{playerId:'901',move:'drop'})).why,/price/i);
 const w=office([],{filler:29});w.D.x['901'].cut=null;const y=w.plan.evaluate({moves:[{k:'cut',id:'901',at:'now'}]});assert.equal(known(y.items[0].pen),false);assert.match(y.items[0].unknown?.join()??y.unknown.join(),/isn’t known/);assert.ok(x.items[0].ok);
});
test('parity: a tag needs a contract that has ended, off the taxi squad, never twice, and one a side (C8)',async()=>{
 const scored=people=>({season:2026,throughWeek:14,calendar:{rows:[{season:2027,key:'contractDeadline',start:'2099-12-31'}]},rosters:{rows:people.map(p=>({playerId:p.id,name:'Player '+p.id,position:p.pos}))},playerScores:{throughWeek:14,rows:people.map((p,i)=>({playerId:p.id,weeks:Array(14).fill(20-i)}))},everyone:{throughWeek:14,rows:people.map((p,i)=>({playerId:p.id,weeks:Array(14).fill(20-i)}))}});
 const one=async(people,id,before=[])=>{
  const a=verdict(plan(people,[...before,id].map(x=>({k:'tag',id:x}))),/tag/),after=people.map(p=>before.includes(p.id)?{...p,type:'Tag',left:[p.left[0],K(9)]}:p),l=await liveSide(after,{season:2027,filler:20,data:scored(people)});return [a,ok(await l.prepare('tag',{playerId:id,season:2027}))];
 };
 const base=pos=>vet('1',[5],{pos});
 for(const pos of ['QB','RB','WR','TE','PK','PN','DL','LB','DB']){const [a,b]=await one([base(pos)],'1');agree(a,b,pos);assert.equal(a,true,pos);}
 for(const [name,p] of [['two years left',vet('1',[5,5])],['tagged this season',vet('1',[5],{type:'Tag'})],['on taxi',vet('1',[2],{type:'Vet-FAA',st:'TAXI_SQUAD'})]]){const [a,b]=await one([p],'1');agree(a,b,name);assert.notEqual(a,true,name);}
 for(const first of ['WR','LB','PK'])for(const second of ['QB','PN','DB','TE']){const [a,b]=await one([vet('1',[5],{pos:first}),vet('2',[5],{pos:second})],'2',['1']);agree(a,b,`${first} then ${second}`);assert.equal(a===true,OFFENSE.includes(first)!==OFFENSE.includes(second),`${first} then ${second}`);}
});
test('parity: taxi counts nothing against the cap and injured reserve half, before and after a move (B2, B3)',async()=>{
 for(let seed=1;seed<=25;seed++){
  const d=dice(9700+seed),people=[vet('5',[d.int(1,9),2],{type:'Rookie-Draft',paid:[K(2)],st:'TAXI_SQUAD',pos:'LB',draft:{year:2025,round:3}}),vet('6',[d.int(1,60),5],{st:'INJURED_RESERVE'}),vet('7',[d.int(1,60),5])],total=async list=>(await liveSide(list,{filler:20})).charged(),was=await total(people);
  const left=id=>people.filter(p=>p.id!==id);
  assert.equal(plan(people,[]).room[0],300000-was,`seed ${seed}`);
  for(const id of ['6','7','5'])assert.equal(300000-await total(left(id)),plan(people,[{k:'cut',id,at:'now'}]).room[0],`seed ${seed}, cut ${id}`);
  assert.equal(300000-await total(people.map(p=>p.id==='5'?{...p,st:undefined}:p)),plan(people,[{k:'up',id:'5'}]).room[0],`seed ${seed}, call-up`);
 }
});

// ---- where they disagree ----
const five=()=>Array.from({length:5},(_,i)=>vet(String(100+i),[8,10,12],{type:'Vet-FAA-BL',average:K(10)}));
const DIFFERENT=[
 ['an expiring rookie tagged (C8, and the ERA pool in A3): the planner counts it at a price nobody knows, the live review refuses it',async()=>{
  const p=vet('1',[5],{type:'Rookie-Draft',paid:[K(5),K(5)],draft:{year:2024,round:2}});return [verdict(plan([p],[{k:'tag',id:'1'}])),ok(await (await liveSide([p],{season:2027,filler:20})).prepare('tag',{playerId:'1',season:2027}))];}],
 ['a loaded contract made even again (C2): the planner says the rules don’t settle whether it still counts, the live review counts it as not loaded',async()=>{
  const people=[vet('1',[5,8,12],{type:'Vet-FAA-BL',average:K(10)}),...five()],to=[K(10),K(10)],x=plan(people,[{k:'rs',id:'1',to}]);assert.equal(x.lim[1].unknown,1);
  return [x.asks.find(t=>/even contract still counts as loaded/.test(t))??true,ok(await (await liveSide(people,{season:2027,filler:20})).prepare('restructure',{playerId:'1',season:2027,to}))];}],
 ['a trade that brings a sixth loaded contract (A6, C2): the planner says 24 hours to fix it, the live review blocks it',async()=>{
  const people=[vet('1',[5,10]),vet('8',[8,10,12],{type:'Vet-FAA-BL',average:K(10),fid:OTHER}),...five()],x=plan(people,[{k:'trade',tid:'t',fid:OTHER,out:['1'],in:['8'],po:[],pi:[],cs:0,cg:0}]);assert.match(x.warn.join(),/6 loaded contracts.*24 hours/);
  const {phone}=await liveSide(people,{season:2027}),S={tr:{busy:false,chk:{state:'ok',sig:'s',c:{loaded_contracts:{status:'over_cap',max:5,rows:[{franchise_id:'0001',loaded_after:6}]}}}}};return [verdict(x,/loaded contracts/),phone.U.trades.canSend(S,{ready:true,sig:'s'},{ok:true})?true:'blocked'];}],
];
for(const [name,both] of DIFFERENT)test(`different: ${name}`,async()=>{const [planner,live]=await both();assert.notEqual(planner===true,live===true,`they agree now, so take this off the list\nplanner: ${planner}\nlive: ${live}`);});
