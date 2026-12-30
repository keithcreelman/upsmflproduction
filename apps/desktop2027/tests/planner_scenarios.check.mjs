// Saved scenarios on the page: the numbers never change, each one says when it was saved and that it isn't a current plan, and its moves go back into a plan
// only from a comparison with the league as it stands at that moment. Made-up players and teams only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make,planStatus,seasonOf} from '../src/data/planner.js';
import {officeTeam} from '../src/data/cap_team.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {Saved} from '../src/components/front_office/scenarios.js';
import {Compare} from '../src/components/front_office/compare_plans.js';
import {deal,league,world,MINE,OTHER,NOW} from './lib/planner_world.mjs';
import {onPage,buttons,drawn,read,leagueSays,leagueSilent} from './lib/planner_page.mjs';

const K=n=>n*1000,CLAIMED={kind:'blindBid',on:'2026-12-09T09:00:00-05:00'},START=/^Start a scenario from it$/;
const PEOPLE=()=>[{id:'1',pos:'WR',type:'Vet-FAA',left:[K(20),K(20),K(20)]},{id:'2',pos:'RB',type:'Vet-WW',left:[K(5)],got:CLAIMED},{id:'3',pos:'WR',type:'Vet-FAA',left:[K(10),K(10),K(10)]},{id:'7',pos:'WR',type:'Vet-FAA',left:[K(12),K(12)],fid:OTHER}];
const MOVES=[{k:'cut',id:'1',at:'end'},{k:'mym',id:'2',years:2}];
/** A team with one saved scenario. now(people, o): the page again, on the league as it is by then. */
function saved(fn){
 leagueSays({charges:K(3),used:1});
 try{onPage(said=>{
  const at=(people=PEOPLE(),o={})=>{const s=league(people,o);return openDesk(s,officeTeam(s,MINE));},d=at();let id;
  d.book.edit(b=>{b.list=[{id:'mine',n:'My plan',moves:structuredClone(MOVES)}];b.cur='mine';b.saved=[];b.checks=[];});
  const e=at();id=e.book.keep('Kept',{snap:e.E.capture(e.book.plan,{now:e.now}),txt:[['Player 1','Cut after the season'],['Player 2','MYM, two years at $5,000']],pk:['Round 6: $0 to $1,000'],at:e.now});
  const open=(x,which=id)=>{x.view.scenario=which;x.view.check=null;return Saved(x);},list=x=>{x.view.scenario=null;return Saved(x);};
  fn({d:e,said,at,id,open,list,plans:()=>e.book.plans.length,press:(parts,words)=>{const b=buttons(parts,words);assert.equal(b.length,1,`${b.length} buttons say ${words}`);b[0].heard.click({currentTarget:b[0]});}});
  e.view.scenario=null;
 });}finally{leagueSilent();}
}
const hurt=(d,fn)=>d.book.edit(b=>fn(b.saved[0]));

test('scenario: opening one compares it with today before its moves can go back into a plan',()=>saved(({d,open,press,plans,said})=>{
 const page=open(d),text=read(page);assert.match(text,/Against todayNothing it rests on has changed since it was saved/);press(page,START);
 assert.equal(plans(),2);assert.deepEqual(d.book.plan.moves.map(m=>m.k),['cut','mym']);assert.match(said(),/^A new scenario with the same moves, at today’s prices\./);assert.equal(d.book.saved.length,1);
}));
test('scenario: rosters, contracts, prices, charges, room, limits and dates that changed are all listed beside that button',()=>saved(({at,open,said,press})=>{
 const has=(x,...lines)=>{const text=read(open(x));for(const l of lines)assert.match(text,l);assert.equal(buttons(open(x),START).length,1);return x;};
 const change=fn=>{const p=PEOPLE();fn(p);return p;};
 has(at(change(p=>{p[0].fid=OTHER;})),/Player 1 is no longer on your roster/,/not counted/,/As a scenario today: 1 not counted/);
 has(at(change(p=>{p[2].left=[K(10),K(14),K(10)];})),/Player 3’s contract changed/);
 has(at(change(p=>{p[0].left=[K(20),K(26),K(20)];})),/The cost of a cut after the season was/);
 has(at(PEOPLE(),{dates:{tagDeadline:'2027-05-27',contractDeadline:'2027-09-08'}}),/The tag deadline was May 20, 2027\. Now May 27, 2027/,/The contract deadline was September 5, 2027|The contract deadline was Sep 5, 2027\. Now Sep 8, 2027/);
 const moved=change(p=>{p[1].got={...CLAIMED,on:'2026-12-04T09:00:00-05:00'};});has(at(moved),/Player 2’s mid-year window closed .*Dec 23.* when you saved\. Now .*Dec 18/);
 leagueSays({charges:K(9),used:4});const x=has(at(),/Penalties already charged to 2027 were \$3,000\. Now \$9,000/,/5 MYMs this season/,/As a scenario today: breaks a rule/);
 press(open(x),START);assert.match(said(),/\d+ things changed since it was saved\. Now: breaks a rule\./);
}));
test('scenario: when the league changes after the comparison was drawn, nothing is copied',()=>saved(({d,open,plans,said,press})=>{
 const page=open(d);leagueSays({charges:K(50),used:1});press(page,START);assert.equal(plans(),1);assert.match(said(),/Something changed just now, so nothing was copied/);
}));
test('scenario: one that can’t be compared is never shown as current and has no way into a plan',()=>{
 for(const part of ['moves','pk','buys','cap','team','other','held','lim','booked','room','res'])saved(({d,open,list,plans})=>{
  hurt(d,s=>{delete s.snap[part];});const text=read(open(d));assert.match(text,/can’t be compared with today/,part);assert.match(text,/its moves can’t go into a scenario/,part);assert.match(text,/Not a current scenario/,part);
  assert.equal(buttons(open(d),START).length,0,part);assert.equal(buttons(list(d),START).length,0);assert.match(read(list(d)),/Part of it is missing.*Can’t be checked/);assert.equal(plans(),1);
 });
});
test('scenario: a past season’s one keeps its own seasons on screen, and can’t be copied',()=>saved(({d,open,list,plans})=>{
 hurt(d,s=>{delete s.snap.season;s.snap.held=s.snap.held.map(k=>k.replace(/^2027/,'2026'));s.at=Date.parse('2025-12-20T12:00:00-05:00');});assert.equal(seasonOf(d.book.saved[0].snap),2025);
 const page=open(d),text=read(page);assert.match(text,/Saved Sat, Dec 20, 12:00 PM ET.*for the 2026 season\. Not a current scenario/);assert.match(text,/It was saved for 2026, and scenarios are now for 2027, so it can’t be compared with today/);
 assert.equal(buttons(page,START).length,0);assert.equal(buttons(page,/^Check against today$/).length,0);
 const head=drawn(page).all(p=>p.tagName==='THEAD').map(p=>p.textContent).find(t=>/^Season/.test(t));assert.equal(head,'Season2025202620272028');assert.equal(plans(),1);
 const row=read(list(d));assert.match(row,/Not a current scenario.*2026 room then.*Can’t be checked/);
 d.view.compareOff=[];assert.match(read(Compare(d)),/“Kept” can’t be compared/);d.view.compareOff=null;
 // the season it names wins over the one its picks show
 assert.equal(make(world([])).recheck({...d.book.saved[0].snap,season:2025}).res,null);
}));
test('scenario: the date and “not a current plan” are on the list, on the open one, and in Compare',()=>saved(({d,open,list})=>{
 const says=/Saved Tue, Dec 15, 12:00 PM ET/;assert.match(read(list(d)),says);assert.match(read(list(d)),/Not a current scenario/);assert.match(read(open(d)),says);assert.match(read(open(d)),/Not a current scenario: every number below is from the day it was saved/);
 d.view.compareOff=[];const text=read(Compare(d));d.view.compareOff=null;assert.match(text,says);assert.match(text,/Not a current scenario/);
}));
test('scenario: its numbers, prices and assumptions stay as saved, whatever the league, the limits or the owner do later',()=>saved(({d,at,open,press,said})=>{
 const kept=structuredClone(d.book.saved[0]),then=x=>{const t=read(open(x)),i=t.indexOf('Moves, at the prices then'),j=t.indexOf('Checked against today');return t.slice(i,j<0?undefined:j);},first=then(d);
 const p=PEOPLE();p[0].left=[K(20),K(30),K(30)];p[1].left=[K(6)];p.push({id:'9',pos:'QB',type:'Vet-FAA',left:[K(40),K(40)]});leagueSays({charges:K(60),used:4});const x=at(p,{now:NOW});
 assert.equal(then(x),first);press(open(x),/^Check against today$/);assert.match(said(),/changes found\. The saved version is as it was/);assert.equal(then(x),first);press(open(x),START);assert.equal(then(x),first);assert.deepEqual(d.book.saved[0],kept);
 // the words kept with it gone, its moves still read at the prices it was saved with
 hurt(d,s=>{delete s.txt;});assert.match(then(x),/MYM, two years at \$5,000/);assert.doesNotMatch(then(x),/\$6,000/);
}));
test('scenario: an earlier check has its own date, isn’t today’s, and has no way into a plan',()=>saved(({d,at,open,press})=>{
 press(open(d),/^Check against today$/);const x=at(PEOPLE().slice(1)),page=(open(x),x.view.check=d.book.checksOf(d.book.saved[0].id)[0].id,Saved(x)),text=read(page);
 assert.match(text,/Against today\d+ things have changed/);assert.match(text,/Checked against today.*Nothing it rests on has changed.*What it came to on the day of the check/);
 const block=drawn(page).all(p=>p.className==='fo-checked');assert.equal(block.length,1);assert.equal(block[0].all(p=>p.tagName==='BUTTON'&&START.test(p.textContent)).length,0);assert.equal(buttons(page,START).length,1);
}));

// ---- the comparison itself ----
test('scenario: one saved before the dates were kept is compared on everything else, and says so',()=>{
 const p=make(world([['1',deal([K(20),K(20)])]])),s=p.capture({moves:[{k:'cut',id:'1',at:'end'}]});assert.equal(s.season,2026);assert.equal(s.cal.tagDeadline,'2027-05-20');assert.deepEqual(p.recheck(s).gaps,[]);
 delete s.cal;const c=p.recheck(s);assert.ok(c.res);assert.match(c.gaps.join(),/league dates then weren’t kept/);
});
test('plan status: worst first, and nothing only when nothing is wrong, unknown or unsettled',()=>{
 const x=make(world([['1',deal([K(20),K(20)])]])).evaluate({moves:[],pk:{'2027-6-0001':{taxi:true}}}),of=o=>planStatus({...x,...o})?.key??null;
 assert.equal(of({}),null);assert.equal(of({warn:['w']}),'check');assert.equal(of({warn:['w'],asks:['a']}),'asks');assert.equal(of({asks:['a'],room:[1,[null,5],1,1]}),'unknown');assert.equal(of({mym:[1,null]}),'unknown');assert.equal(of({mym:[0,null]}),null,'not asked for, so not missed');
 assert.equal(of({lim:x.lim.map((l,k)=>k===1?{...l,unknown:1}:l)}),'unknown');const items=[{ok:false}];assert.equal(of({items,room:[null,null,1,1]}),'out');assert.equal(of({items,stop:['s']}),'stop');assert.equal(planStatus({...x,items,stop:['s']}).text,'Breaks a rule, 1 not counted');
});
test('later seasons: over the limit assumed for them is a note, never silence',()=>{
 const p=make(world([['1',deal([K(1),K(1),K(299)])],['2',deal([K(1),K(1),K(2)])],['3',deal([K(1),K(1)])]])),warn=(cap)=>p.evaluate({moves:[{k:'cut',id:'3',at:'end'}],pk:{'2027-6-0001':{taxi:true}},cap}).warn.join();
 assert.match(warn(),/2028 would be \$1,000 over the \$300,000 limit assumed for it/);assert.doesNotMatch(warn({2028:K(301)}),/assumed/);
});
