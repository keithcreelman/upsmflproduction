// Seven gaps an independent review found in the planner (December 24, 2026), each held shut here. Made-up players and teams only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,planStatus,RULES} from '../src/data/planner.js';
import {officeTeam} from '../src/data/cap_team.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {PlanTrade} from '../src/components/front_office/trade_plan.js';
import {MyPlan} from '../src/components/front_office/plan_page.js';
import {limitsToday} from '../src/components/front_office/cap_head.js';
import {Saved} from '../src/components/front_office/scenarios.js';
import {deal,league,run,world,MINE,OTHER,OPENS,ROOKIE} from './lib/planner_world.mjs';
import {onPage,buttons,drawn,read,leagueSays,leagueSilent} from './lib/planner_page.mjs';

const K=n=>n*1000,THIRD='0003',START=/^Start a live plan from it$/,DOWN={pk:{'2027-6-0001':{taxi:true}}};
const vet=(id,left,o={})=>({id,pos:'WR',type:'Vet-FAA',left:left.map(K),...o}),LOADED={type:'Vet-FAA-BL',average:K(12)};
const trade=(fid,out,get,o={})=>({k:'trade',tid:`${fid}-${out}-${get}`,fid,out,in:get,po:[],pi:[],cs:0,cg:0,...o});
/** The page on a made-up league, with a plan of these moves open. fn gets the desk, what the page last said, and the page again on another league. */
function desk(people,moves,fn,o={}){
 leagueSays({charges:0,used:0});
 try{return onPage(said=>{
  const at=(list=people)=>{const s=league(list,{teams:[THIRD],...o});return openDesk(s,officeTeam(s,MINE));},d=at();
  d.book.edit(b=>{b.list=[{id:'mine',n:'My plan',moves:structuredClone(moves),pk:{},buys:[],cap:{}}];b.cur='mine';b.saved=[];b.checks=[];});d.view.trade=null;d.view.scenario=null;
  try{return fn(at(),said,at);}finally{d.view.trade=null;d.view.scenario=null;}
 });}finally{leagueSilent();}
}
const tradePage=(d,t)=>{d.view.trade=structuredClone(t);return read(PlanTrade(d));};

// ---- the other team in a trade, after the plan's earlier moves ----
const FIVE=Array.from({length:5},(_,i)=>vet(String(300+i),[8,12],{...LOADED,fid:OTHER})),CHAIN=[vet('1',[5,5,5]),vet('10',[5,20,10],{...LOADED,fid:THIRD}),vet('20',[5,5],{fid:OTHER}),...FIVE];
test('review: a player who comes in one trade and goes out in the next still counts toward the next team’s limits',()=>{
 desk(CHAIN,[trade(THIRD,['1'],['10'])],d=>{
  const text=tradePage(d,trade(OTHER,['10'],['20']));assert.match(text,/With this trade, [^.]*A trade brings them to 6 loaded contracts/);assert.doesNotMatch(text,/couldn’t be checked|isn’t with/);
 });
 // the same trade with a contract that isn't loaded breaks nothing, and says nothing
 desk(CHAIN.map(p=>p.id==='10'?vet('10',[20,20,20],{fid:THIRD}):p),[trade(THIRD,['1'],['10'])],d=>assert.doesNotMatch(tradePage(d,trade(OTHER,['10'],['20'])),/With this trade, |couldn’t be checked/));
});
test('review: a pick that comes in one trade and goes out in the next is worked out for the next team too',()=>{
 const first=trade(THIRD,['1'],[],{pi:['2027-2-0003']}),t=trade(OTHER,['2'],['20'],{po:['2027-2-0003']}),people=[vet('2',[8,12],LOADED),...CHAIN];
 desk(people,[first],d=>{const text=tradePage(d,t);assert.match(text,/With this trade, [^.]*A trade brings them to 6 loaded contracts/);assert.doesNotMatch(text,/couldn’t be checked/);},{picks:[[2,THIRD]]});
});
test('review: two trades with the same team are counted together for it, and so is what this plan did to a contract first',()=>{
 const four=[vet('1',[8,12],LOADED),vet('2',[8,12],LOADED),vet('20',[5,5],{fid:OTHER}),vet('21',[5,5],{fid:OTHER}),...FIVE.slice(0,4)];
 desk(four,[trade(OTHER,['1'],['20'])],d=>assert.match(tradePage(d,trade(OTHER,['2'],['21'])),/With this plan’s trades, [^.]*brings them to 6 loaded contracts/));
 // restructured first, so it is loaded by the time it is traded
 const flat=[vet('3',[10,10,10]),vet('20',[5,5],{fid:OTHER}),...FIVE];
 desk(flat,[],d=>assert.doesNotMatch(tradePage(d,trade(OTHER,['3'],['20'])),/With this trade, /));
 desk(flat,[{k:'rs',id:'3',to:[K(8),K(12)]}],d=>{const text=tradePage(d,trade(OTHER,['3'],['20']));assert.match(text,/With this trade, [^.]*brings them to 6 loaded contracts/);assert.doesNotMatch(text,/isn’t worked out|couldn’t be checked/);});
});
test('review: when the other team’s side can’t be worked out, the page says its limits weren’t checked',()=>{
 desk(CHAIN,[trade(THIRD,['1'],['10'])],d=>{
  const real=d.E.across;d.E.across=()=>null;try{assert.match(tradePage(d,trade(OTHER,['10'],['20'])),/limits couldn’t be checked/);}finally{d.E.across=real;}
  assert.doesNotMatch(tradePage(d,trade(OTHER,['999'],['20'])),/limits couldn’t be checked/,'a trade that can’t be made says why instead');
 });
 // made even by a restructure, so nobody can say whether it still counts: it may be their sixth
 desk([vet('3',[10,8,12],LOADED),vet('20',[5,5],{fid:OTHER}),...FIVE],[{k:'rs',id:'3',to:[K(10),K(10)]}],d=>assert.match(tradePage(d,trade(OTHER,['3'],['20'])),/With this trade, [^.]*1 contract can’t be read as loaded or not, so the limit of 5 may be passed/));
});

// ---- the taxi squad needs a defender ----
const TAXI=[['T1',deal([K(2),K(2)],ROOKIE),{pos:'DL',st:'TAXI_SQUAD'}],['T2',deal([K(2),K(2)],ROOKIE),{pos:'WR',st:'TAXI_SQUAD'}]],NEEDS=/taxi squad/,only=(x)=>x.stop.filter(t=>NEEDS.test(t));
test('review: a plan that leaves the taxi squad with no defender breaks a rule, by a move up or a cut',()=>{
 for(const move of [{k:'up',id:'T1'},{k:'cut',id:'T1',at:'now'}]){
  const x=run(TAXI,[move],{taxi:0,filler:27,plan:DOWN});assert.deepEqual(only(x),['That leaves no defender on the taxi squad this season. It needs at least 1.'],move.k);assert.equal(planStatus(x).key,'stop');
 }
 for(const move of [{k:'up',id:'T2'},{k:'cut',id:'T1',at:'end'}])assert.deepEqual(only(run(TAXI,[move],{taxi:0,filler:27,plan:DOWN})),[]);
 // once the off-season opens this season's squad is no longer checked
 assert.deepEqual(only(run(TAXI,[{k:'up',id:'T1'}],{taxi:0,filler:27,plan:DOWN,now:OPENS+1})),[]);
});
test('review: a taxi squad already without a defender is said that way, and no move is blamed for it',()=>{
 const x=run([TAXI[1],['1',deal([K(9),K(9)])]],[{k:'cut',id:'1',at:'end'}],{taxi:0,plan:DOWN});assert.deepEqual(only(x),['The taxi squad already had no defender before this plan. It needs at least 1.']);
 assert.deepEqual(only(run([TAXI[1]],[],{taxi:0,plan:DOWN})),[],'nothing planned, so nothing to say about a plan');
});
test('review: next season without a taxi defender is a note, not a broken rule',()=>{
 const x=run(TAXI,[{k:'cut',id:'T1',at:'end'}],{taxi:0,filler:27,plan:DOWN}),said=x.warn.filter(t=>NEEDS.test(t));assert.deepEqual(only(x),[]);assert.deepEqual(said,['No defender is on the taxi squad for 2027 yet. It needs at least 1, and a rookie you draft could be it.']);
 assert.deepEqual(run(TAXI,[{k:'cut',id:'T2',at:'end'}],{taxi:0,filler:27,plan:DOWN}).warn.filter(t=>NEEDS.test(t)),[]);
});
test('review: an empty taxi squad reads the same in a plan as in today’s limits',()=>{
 const people=[{id:'5',pos:'LB',type:'Rookie-Draft',left:[K(2),K(2)],paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3}}];
 desk(people,[{k:'up',id:'5'}],d=>assert.match(d.x.stop.join(),/no defender on the taxi squad this season/),{taxi:0});
 desk([],[],d=>assert.equal(limitsToday(d).find(l=>l[0]==='Defenders on taxi')[2],'bad'),{taxi:0});
});
test('review: defenders on the taxi squad are in the plan’s list of limits, both seasons',()=>{
 const people=[{id:'5',pos:'LB',type:'Rookie-Draft',left:[K(2),K(2)],paid:[K(2)],st:'TAXI_SQUAD',draft:{year:2025,round:3}}];
 desk(people,[{k:'up',id:'5'}],d=>{const box=drawn(MyPlan(d)).all(p=>p.className==='fo-lims')[0],row=box.children.filter(c=>/Defenders on taxi/.test(c.textContent));assert.deepEqual(row.map(c=>[c.textContent,c.className??'']),[['0 at least 1Defenders on taxi, 2026 was 1','is-bad'],['0 at least 1Defenders on taxi, 2027 was 1','']]);},{taxi:0});
});
test('review: a taxi defender gone since a scenario was saved is reported',()=>{
 const people=[['1',deal([K(9),K(9)])],...TAXI],E=o=>make(world(o,{taxi:0})),plan={moves:[],...DOWN},s=E(people).capture(plan),c=E(people.map(p=>p[0]==='T1'?[p[0],p[1],{...p[2],st:'ROSTER'}]:p)).recheck(s);
 assert.match(c.found.map(f=>f.x).join(' '),/The team has no defender on the taxi squad\. It needs at least 1\./);assert.doesNotMatch(E(people).recheck(s).found.map(f=>f.x).join(' '),/defender/);
});

// ---- a damaged move or cap limit in a saved scenario ----
const TWO=[vet('1',[20,20,20]),vet('3',[10,10])],KEPT=[{k:'cut',id:'1',at:'end'},{k:'ext',id:'3',years:1}];
/** The page with one saved scenario, after hurt(snap) has been at it. */
const saved=(hurt,fn,people=TWO)=>desk(people,KEPT,(d,said,at)=>{
 const id=d.book.keep('Kept',{snap:d.E.capture(d.book.plan,{now:d.now}),txt:[],pk:[],at:d.now});hurt(d.book.saved[0].snap,d);
 const open=(x=d)=>{x.view.scenario=id;x.view.check=null;return Saved(x);},press=(page=open())=>{const b=buttons(page,START);assert.equal(b.length,1);b[0].heard.click({currentTarget:b[0]});};return fn({d,said,at,id,open,press});
});
test('review: a scenario with a damaged move or cap limit reads as damaged and can’t be started',()=>{
 for(const [hurt,words] of [[s=>{s.moves[1].years=9;},/its moves/],[s=>{s.moves[1].years='1';},/its moves/],[s=>{s.moves[0].id='x';},/its moves/],[s=>{s.cap={2028:'lots'};},/the cap limits it assumed/],[s=>{s.cap={2028:-5};},/the cap limits it assumed/],[s=>{s.buys=[{pos:'WR',amt:'lots',years:1}];},/its planned auction spending/],[s=>{s.buys=[{pos:'WR',amt:K(4),years:9}];},/its planned auction spending/],[s=>{s.pk={'2027-2-0001':'taxi'};},/what its picks cost/]])
  saved(hurt,({d,open})=>{const page=open(),text=read(page);assert.match(text,/can’t be compared with today/);assert.match(text,words);assert.equal(buttons(page,START).length,0);assert.equal(d.book.plans.length,1);});
 saved(s=>{s.cap={2028:K(310)};},({d,press,said})=>{press();assert.deepEqual([d.book.plans.length,d.book.plan.moves.length,d.book.plan.cap],[2,2,{2028:K(310)}]);assert.doesNotMatch(said(),/left out/i);});
});
test('review: anything a live plan can’t hold is named when it starts, never dropped in silence',()=>{
 const crowd=Array.from({length:61},(_,i)=>vet(String(1000+i),[2,2]));
 saved((s,d)=>{const all=crowd.map(p=>({k:'cut',id:p.id,at:'end'}));Object.assign(s,JSON.parse(JSON.stringify(d.E.capture({moves:all},{now:d.now}))));},({d,press,said})=>{
  press();assert.equal(d.book.plan.moves.length,60);assert.match(said(),/Left out: Player 1060, cut after the season\./);assert.doesNotMatch(said(),/with the same moves/);
 },[...TWO,...crowd]);
});
test('review: pressing Start twice makes one live plan',()=>saved(()=>{},({d,open,press})=>{
 const heard=[],was=globalThis.addEventListener;globalThis.addEventListener=(k,f)=>{if(k==='hashchange')heard.push(f);};
 try{
  const page=open();press(page);press(open());press(page);assert.equal(d.book.plans.length,2);
  // on the next page, it can be started again
  heard.forEach(f=>f());globalThis.location.hash='';press(open());assert.equal(d.book.plans.length,3);heard.forEach(f=>f());
 }finally{globalThis.addEventListener=was;}
}));

// ---- what a comparison with today leaves out ----
test('review: an extension window that moved is reported for a player this plan trades for',()=>{
 const win=(by)=>[['extend',Date.parse(by),null]],people=by=>[['1',deal([K(9),K(9)])],['8',deal([K(5)]),{fid:OTHER,win:win(by)}]],E=by=>make(world(people(by)));
 const s=E('2026-12-18T20:00:00-05:00').capture({moves:[trade(OTHER,['1'],['8']),{k:'ext',id:'8',years:1}],...DOWN}),c=E('2026-12-28T20:00:00-05:00').recheck(s);
 assert.match(c.found.map(f=>f.x).join(' '),/Player 8’s extension window closed Fri, Dec 18, 8:00 PM ET when you saved\. Now Mon, Dec 28, 8:00 PM ET\./);
});
test('review: a scenario saved under other rules says so; one that kept no rules says that',()=>{
 const E=make(world([['1',deal([K(9),K(9)])]])),s=E.capture({moves:[{k:'cut',id:'1',at:'end'}],...DOWN}),of=o=>E.recheck({...s,...o});
 assert.doesNotMatch(of({}).found.map(f=>f.x).join(' '),/rules/i);
 const other=of({rules:'UPS rules read Dec 1, 2026'}).found;assert.deepEqual(other,[{t:'rule',x:`It was saved under “UPS rules read Dec 1, 2026”. Plans now use “${RULES}”, so a move that counted then may not now.`}]);
 for(const rules of [undefined,null,7])assert.match(of({rules}).gaps.join(' '),/The rules it was saved under weren’t kept/);
});

// ---- picks nobody has placed ----
test('review: a pick with no active-or-taxi choice is said, and breaks nothing',()=>{
 const picks=[2,3,1].map(r=>({y:2027,r,o:MINE,h:MINE})),x=pk=>run([['1',deal([K(9),K(9)])]],[{k:'cut',id:'1',at:'end'}],{D:{picks},plan:{pk}}),said=v=>[...v.warn,...v.stop].filter(t=>/not placed/.test(t));
 assert.deepEqual([x({}).unplaced,x({'2027-6-0001':{taxi:true}}).unplaced,x({'2027-6-0001':{taxi:true},'2027-2-0001':{taxi:false},'2027-3-0001':{taxi:true}}).unplaced],[3,2,0]);assert.deepEqual(said(x({})),[]);
 desk([],[{k:'cut',id:'901',at:'now'}],d=>{const row=()=>drawn(MyPlan(openDesk(d.snapshot,d.team))).textContent;assert.match(row(),/2 picks not placed/);assert.match(row(),/Players for 2027[^.]*2 picks not placed/);
  d.book.edit((_,p)=>{p.pk={'2027-2-0001':{taxi:true},'2027-6-0001':{taxi:false}};});assert.doesNotMatch(row(),/not placed/);},{picks:[[2]]});
});
