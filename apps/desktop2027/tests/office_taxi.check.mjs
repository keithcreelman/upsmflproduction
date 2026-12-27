// Sending a player to the taxi squad. Expected answers come from the league's rules (docs/league_context_v1.md, B2, T2.4, G14) and from the independent
// case list for this area (TAX-03 to TAX-19). The same questions are also put to the league's own rule file, read from the main branch's history.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {taxiVerdict,taxiRoom,usedWords,TAXI,countedWeeks,earlierCallups,joinHistory} from '../src/data/taxi_rule.js';
import {usesWeek} from '../src/data/callup_week.js';
import {taxiEligible} from '../src/data/cap_cut.js';
import {activeIn2025,RECORDED_2025} from '../src/data/taxi_2025.js';
import {readTaxi2025,taxiText,OUTPUT} from '../scripts/build_taxi_2025.mjs';
import {countsApart,officeTeam} from '../src/data/cap_team.js';
import {setLeagueAnswers} from '../src/data/league_answers.js';
import {starts} from '../src/components/front_office/actions_tab.js';
import {league,MINE} from './lib/planner_world.mjs';
const APP=fileURLToPath(new URL('..',import.meta.url)),RULE='14c93043fa9f:worker/src/taxi_rule.js';
const theirs=await import('data:text/javascript;base64,'+Buffer.from(execFileSync('git',['show',RULE],{cwd:APP})).toString('base64'));
const ask=o=>taxiVerdict({season:2026,round:2,year:2026,contractStatus:'Rookie-Draft',weeks:[],unscored:0,sawInjuredReserve:false,active2025:null,draftKnown:true,...o});

test('who is eligible: the case list',()=>{
 const yes=o=>assert.equal(ask(o).eligible,true,JSON.stringify(o)),no=(o,why)=>{const v=ask(o);assert.equal(v.eligible,false,JSON.stringify(o));assert.match(v.text,why);};
 yes({weeks:[1,2,3]});                                             // TAX-03: back after the third week
 assert.equal(ask({weeks:[1,2,3]}).text,'Eligible · 0 of 3 call-ups left');
 no({weeks:[1,2,3,4]},/permanently promoted after three temporary call-ups/);   // TAX-04
 no({round:1},/Round 1 selection/);                                // TAX-06
 yes({round:6});                                                   // TAX-12, TAX-19: Round 6, a kicker included
 no({contractStatus:'Vet-WW',weeks:[]},/released/);no({contractStatus:'Rookie-WW'},/released/);   // TAX-13
 no({year:2025,active2025:true},/active during 2025 \(legacy promotion\)/);     // TAX-14
 no({year:2023,active2025:false},/taxi window ended/);             // TAX-15
 yes({season:2027,year:2026,weeks:[],earlier:2});                            // TAX-16: ending a season active is not permanent
 no({round:null,year:null,contractStatus:'Rookie-WW'},/not a UPS Rookie Draft pick/);             // TAX-18
 yes({year:2024,active2025:false,weeks:[6]});
});
test('a missing fact is never a yes',()=>{
 for(const [o,why] of [[{draftKnown:false},/Draft record/],[{contractStatus:null},/contract/],[{year:2025},/2025/],[{weeks:null},/call-ups this season/],[{sawInjuredReserve:true},/injured reserve/],[{weeks:[1,2,3],unscored:1},/fourth/],[{unscored:undefined},/fourth|lineups/],[{firstTime:true},/first time after the contract deadline/]]){
  const v=ask(o);assert.equal(v.eligible,null,JSON.stringify(o));assert.equal(v.text,'Eligibility can’t be confirmed');assert.match(v.detail,why);}
 // what is certain stays certain beside it
 assert.equal(ask({weeks:[1,2,3,4],sawInjuredReserve:true}).eligible,false);assert.equal(ask({round:1,weeks:null}).eligible,false);
 assert.equal(usedWords(ask({sawInjuredReserve:true}),[]),null);assert.equal(usedWords(ask({weeks:[11,12]}),[11,12]),'2 of 3 call-ups used (Weeks 11 and 12)');
});
test('the league’s own rule gives the same answer, and the same reason, wherever both know the facts',()=>{
 let n=0;
 for(const season of [2026,2027])for(const round of [0,1,2,5,6])for(const year of [0,2023,2024,2025,2026])for(const contractStatus of ['Rookie-Draft','Vet-WW','Rookie-MYM','Vet-Ext1'])for(const used of [0,1,3,4,6])for(const active2025 of [true,false,null]){
  if(!round!==!year||year>season)continue;
  const legacy2025=year>2025?false:active2025,before=season>2026&&year<season?Math.min(used,2):0,a=ask({season,round:round||null,year:year||null,contractStatus,weeks:Array.from({length:used-before},(_,i)=>i+1),earlier:before,active2025});
  const b=theirs.taxiEligibility({upsRound:round,upsYear:year,season,contractStatus,isTaxi:false,isIr:false,used,pending:0,permanent:theirs.taxiPermanent({used,marked:0,legacy2025:false}),legacy2025});
  const where=JSON.stringify({season,round,year,contractStatus,used,active2025});assert.equal(a.eligible,b.eligible,where);
  if(a.eligible===false)assert.equal(a.text,b.text,where);n++;
 }
 assert.ok(n>1000);assert.equal(TAXI.callups,theirs.TAXI_CALLUPS_MAX);
});
test('room on the taxi squad: ten at most, one defender, and 27 left on the active roster',()=>{
 const squad={active:29,taxi:6,defenders:1};
 assert.equal(taxiRoom(squad,'WR').ok,true);
 assert.match(taxiRoom({...squad,taxi:10},'WR').why,/full: 10 of 10/);                              // TAX-10
 assert.match(taxiRoom({...squad,taxi:9,defenders:0},'WR').why,/no defender/);                      // TAX-11
 assert.equal(taxiRoom({...squad,taxi:9,defenders:0},'LB').ok,true);assert.match(taxiRoom({...squad,taxi:9,defenders:0},'PK').why,/kickers and punters/);   // TAX-19
 assert.match(taxiRoom({...squad,defenders:0},'WR').note,/needs a defensive player/);
 assert.match(taxiRoom({...squad,active:27},'WR').why,/active roster has 27 players/);assert.equal(taxiRoom({...squad,active:28},'WR').ok,true);
});
test('the 2025 record is rebuilt from the league’s archive, and says nothing about anyone else',async()=>{
 const r=await readTaxi2025(APP);assert.equal(taxiText(r),readFileSync(OUTPUT,'utf8'));
 assert.equal(RECORDED_2025,r.yes.length+r.no.length);assert.equal(activeIn2025(r.yes[0]),true);assert.equal(activeIn2025(r.no[0]),false);assert.equal(activeIn2025('1'),null);
});
test('a cut is free only when he can still go to the taxi squad for certain',()=>{
 const cut=o=>taxiEligible({contractStatus:'Rookie-Draft',season:2026,draftYear:2025,draftRound:3,onTaxi:true,weeksActive:0,unscoredWeeks:0,sawInjuredReserve:false,...o});
 assert.equal(cut({active2025:false}),true);assert.equal(cut({active2025:true}),false);assert.equal(cut({}),null);
 // on the active roster with three used, this week could be the fourth
 assert.equal(cut({active2025:false,onTaxi:false,weeksActive:2}),true);assert.equal(cut({active2025:false,onTaxi:false,weeksActive:3}),null);assert.equal(cut({active2025:false,sawInjuredReserve:true}),null);
});

// §B2: "Weeks are cumulative across seasons", "a TOTAL across the player's entire taxi-eligibility window, NOT per-season". §B2, 11: an unresolved history is never priced at $0.
test('call-ups add up across seasons, and a season that isn’t on record is never a yes',()=>{
 const in2027=o=>ask({season:2027,year:2025,active2025:false,...o}),free=o=>taxiEligible({contractStatus:'Rookie-Draft',season:2027,draftYear:2025,draftRound:3,onTaxi:true,weeksActive:0,unscoredWeeks:0,sawInjuredReserve:false,active2025:false,...o});
 const gone=in2027({weeks:[2],earlier:3});assert.equal(gone.eligible,false);assert.match(gone.text,/permanently promoted after three temporary call-ups/);assert.match(gone.detail,/4 scoring weeks since 2026/);
 assert.equal(free({weeksActive:1,earlier:3}),false);
 // three used in 2026 and none since: he can still go back, with none left
 assert.equal(in2027({weeks:[],earlier:3}).text,'Eligible · 0 of 3 call-ups left');assert.equal(free({earlier:3}),true);assert.equal(free({earlier:3,onTaxi:false}),null,'on the active roster this week could be the fourth');
 assert.equal(usedWords(in2027({weeks:[2],earlier:2}),[2]),'3 of 3 call-ups used (2 before this season, Week 2)');
 for(const earlier of [undefined,null]){
  const v=in2027({weeks:[2],earlier});assert.equal(v.eligible,null);assert.equal(v.text,'Eligibility can’t be confirmed');assert.match(v.detail,/earlier seasons/);assert.equal(usedWords(v,[2]),null);
  assert.equal(free({weeksActive:1,earlier}),null);assert.equal(free({draftYear:2026,active2025:null,earlier}),null);
  assert.equal(in2027({weeks:[1,2,3,4],earlier}).eligible,false,'four this season settle it alone');
 }
 // a 2027 pick has no earlier season, and a 2026 pick owes nothing to 2025
 assert.equal(in2027({year:2027,active2025:null,weeks:[]}).eligible,true);assert.equal(free({draftYear:2027,active2025:null}),true);assert.equal(free({draftYear:2026,active2025:null,earlier:1}),true);
});

// ---------- on the page: a made-up team ----------
const rookie=(id,o={})=>({id,pos:'WR',type:'Rookie-Draft',left:[5000,5000,5000],draft:{year:2026,round:2},...o});
/** weeks: {player id: scoring weeks he was active}. taxiMoves: players with a taxi move this season. */
function world(people,{weeks={},taxiMoves=people.map(p=>p.id),filler=28,points=()=>1,nfl='DEN'}={}){
 const s=league(people,{filler,scores:true,dates:{}});for(const r of s.rosters.rows)r.nflTeam=nfl;
 s.playerScores.lineups=Array.from({length:14},(_,i)=>({week:i+1,franchiseId:MINE,players:Object.entries(weeks).filter(([,w])=>w.includes(i+1)).map(([playerId])=>({playerId,points:points(i+1)}))}));
 s.transactions.rows.push(...taxiMoves.map(id=>({at:Date.parse('2026-10-01T12:00:00Z')/1000,kind:'taxi',franchiseId:MINE,partnerId:null,added:[],removed:['p'+id],amount:null})));
 return s;
}
const team=(people,o)=>officeTeam(world(people,o),MINE);
const action=(t,id,key='totaxi')=>t.rows.find(r=>r.id===id).actions.find(a=>a.key===key);
test('the page offers it to an eligible player, with what it does, and starts the one roster move',()=>{
 const t=team([rookie('71')],{weeks:{71:[11,12]}}),r=t.rows.find(x=>x.id==='71'),a=action(t,'71');
 assert.equal(a.state,'now');assert.match(a.detail,/\$5,000 stops counting/);assert.match(a.detail,/2 of 3 call-ups used \(Weeks 11 and 12\)/);
 const [go]=starts(r,a,2026);assert.deepEqual([go.label,go.id,go.args],['Send to taxi','roster_move',{playerId:'71',move:'to_taxi'}]);
 // 28 fillers and him are active; one defender is on the taxi squad already
 assert.ok(go.estimate.lines.includes('Active roster: 29 now, 28 after.'));assert.ok(go.estimate.lines.includes('Taxi squad: 1 of 10 now, 2 after.'));
});
test('the page says why not, and offers no button',()=>{
 const no=(people,o,why,say)=>{const t=team(people,o),r=t.rows.find(x=>x.id===people[0].id),a=action(t,people[0].id);assert.equal(a.state,'closed');assert.match(a.detail,why);assert.equal(a.say,say);};
 no([rookie('71',{draft:{year:2026,round:1}})],{},/Round 1 selection/,'Not eligible');
 no([rookie('71')],{weeks:{71:[1,2,3,4]}},/fourth one was permanent/,'Not eligible');
 no([rookie('71')],{taxiMoves:[]},/hasn’t settled/,'Can’t be confirmed');
 no([rookie('71',{draft:{year:2025,round:2}})],{},/2025 isn’t on record/,'Can’t be confirmed');
 no([rookie('71')],{filler:26},/active roster has 27 players/,'No room now');
 assert.equal(action(team([{id:'72',pos:'WR',type:'Vet-FAA',left:[5000]}]),'72'),undefined,'a veteran has no such line');
});
test('calling him up says which call-up it would be, and when it would be permanent',()=>{
 const said=(weeks,o={})=>action(team([rookie('71',{st:'TAXI_SQUAD',...o})],{weeks:{71:weeks}}),'71','callup').detail;
 assert.match(said([]),/his first call-up/);assert.match(said([5,6]),/his third call-up/);assert.match(said([5,6,7]),/his fourth, and then he can’t go back/);
 assert.match(said([],{draft:{year:2025,round:2}}),/can’t be confirmed here/);
});
test('the page a season on: the league’s own count is used once it has been read, and an open page only has to draw again',()=>{
 const s=league([rookie('71',{draft:{year:2026,round:2},left:[5000,5000],paid:[5000]})],{scores:true,dates:{}});for(const r of s.rosters.rows)r.nflTeam='DEN';
 Object.assign(s,{season:2027,snapshotDate:'2027-12-15',sourceCommitUtc:'2027-12-15T17:00:00Z'});s.rosters.byes={DEN:9};s.calendar.rows.push({season:2027,key:'freeAgentAuction',start:'2027-07-31'},{season:2027,key:'contractDeadline',start:'2027-09-05'});
 s.playerScores.lineups=Array.from({length:14},(_,i)=>({week:i+1,franchiseId:MINE,players:i===1?[{playerId:'71',points:1}]:[]}));
 const now=()=>officeTeam(s,MINE).rows.find(r=>r.id==='71');let said=null;setLeagueAnswers(name=>name==='taxiCallups'?said:null);
 try{assert.equal(now().taxi.eligible,null,'not read yet');said={franchiseId:'0009',history:{2026:{71:[3]}}};assert.deepEqual([now().taxi.eligible,now().taxi.earlier],[true,1],'a league-wide answer, whoever asked');
  said={franchiseId:'0009',history:{2026:{71:[3,4,5]}}};assert.equal(now().taxi.eligible,false);said={history:{2026:{71:null}}};assert.equal(now().taxi.eligible,null);said={history:{}};assert.equal(now().taxi.eligible,null,'last season isn’t final');
 }finally{setLeagueAnswers(null);}
});
// The same player a season on: three weeks active in 2026, active again in 2027's Week 2.
test('the page a season on: last season’s call-ups count, and without them he is never eligible and never free to cut',()=>{
 const at=callups=>{
  const s=league([rookie('71',{draft:{year:2026,round:2},left:[5000,5000],paid:[5000]})],{scores:true,dates:{}});
  for(const r of s.rosters.rows)r.nflTeam='DEN';s.rosters.byes={DEN:9};s.season=2027;s.snapshotDate='2027-12-15';s.sourceCommitUtc='2027-12-15T17:00:00Z';s.calendar.rows.push({season:2027,key:'freeAgentAuction',start:'2027-07-31'},{season:2027,key:'contractDeadline',start:'2027-09-05'});
  s.playerScores.lineups=Array.from({length:14},(_,i)=>({week:i+1,franchiseId:MINE,players:i===1?[{playerId:'71',points:1}]:[]}));if(callups)s.callupHistory=callups;
  return officeTeam(s,MINE).rows.find(r=>r.id==='71');};
 const of=(r,key)=>r.actions.find(a=>a.key===key);
 const four=at({2026:{71:[3,4,9]}});assert.equal(four.taxi.eligible,false);assert.equal(of(four,'totaxi').say,'Not eligible');assert.ok(four.cut.cost>0,'a normal penalty');
 const unknown=at(null);assert.equal(unknown.taxi.eligible,null);assert.equal(of(unknown,'totaxi').say,'Can’t be confirmed');assert.equal(unknown.cut.cost,null);assert.doesNotMatch(of(unknown,'cut').detail,/No penalty/);
 const none=at({2026:{71:[]}});assert.equal(none.taxi.eligible,true,'on record with no weeks');assert.equal(none.cut.cost,0);
 for(const history of [{2026:{}},{2026:{71:null}}]){const r=at(history);assert.equal(r.taxi.eligible,null,'not in the record, or held there for review');assert.equal(r.cut.cost,null,'never $0');}
});

// Two records of a finished season: the one saved from MFL's pages with this build, and the league server's own count. Nothing else compares them.
test('the saved record and the league’s count are set side by side: the same weeks are one count, anything else is no count',()=>{
 const join=(saved,league)=>joinHistory(saved&&{2026:saved},league&&{2026:league}),at=(j,id='71')=>[j.history?.[2026]?.[id],j.apart[id]];
 assert.deepEqual(at(join({71:[3,5]},{71:[5,3]})),[[3,5],undefined],'the same weeks, however they are listed');assert.deepEqual(at(join({71:[]},{71:[]})),[[],undefined]);
 for(const [saved,league] of [[[3,5],[3,5,9]],[[3,5],[3,6]],[[],[4]],[[1,2,3,4],[1,2,3,4,5]]])assert.deepEqual(at(join({71:saved},{71:league})),[null,[{season:2026,saved,league}]]);
 // one of them holds him for review, or doesn't list him: that isn't agreement
 assert.deepEqual(at(join({71:null},{71:[3]})),[null,[{season:2026,saved:null,league:[3]}]]);assert.deepEqual(at(join({71:[3]},{})),[null,[{season:2026,saved:[3],league:null}]]);assert.deepEqual(at(join({71:null},{71:null})),[null,undefined],'neither knows: not known, and nothing to compare');
 // only one of them has the season: it stands
 assert.deepEqual(at(join({71:[3]},null)),[[3],undefined]);assert.deepEqual(at(join(null,{71:[3]})),[[3],undefined]);assert.deepEqual(joinHistory(null,null),{history:null,apart:{}});assert.deepEqual(joinHistory({2026:{71:[1]}},{2027:{71:[2]}}).history,{2026:{71:[1]},2027:{71:[2]}});
});
test('the page a season on: when the two counts differ it says so, with both, and shows no price as certain, the league’s included',()=>{
 const at=(saved,league,{type,price=0}={})=>{
  const s=league_(type);s.callupHistory=saved&&{2026:{71:saved}};setLeagueAnswers(name=>name==='taxiCallups'?league===undefined?null:{history:{2026:{71:league}}}:name==='cutPrices'?{franchiseId:MINE,chargedTo:2028,players:{71:{price,exempt:!price}}}:null);
  try{const r=officeTeam(s,MINE).rows.find(r=>r.id==='71');return {taxi:r.taxi,cut:r.cut,said:key=>r.actions.find(a=>a.key===key),apart:countsApart(s)?.(MINE)};}finally{setLeagueAnswers(null);}},
 league_=type=>{const s=league([rookie('71',{draft:{year:2026,round:2},left:[5000,5000],paid:[5000],...(type?{type}:{})})],{scores:true,dates:{}});for(const r of s.rosters.rows)r.nflTeam='DEN';
  Object.assign(s,{season:2027,snapshotDate:'2027-12-15',sourceCommitUtc:'2027-12-15T17:00:00Z'});s.rosters.byes={DEN:9};s.calendar.rows.push({season:2027,key:'freeAgentAuction',start:'2027-07-31'},{season:2027,key:'contractDeadline',start:'2027-09-05'});
  s.playerScores.lineups=Array.from({length:14},(_,i)=>({week:i+1,franchiseId:MINE,players:[]}));return s;};
 // a week apart decides whether the cut is free, so neither count is used, and the league's own price isn't shown as his
 for(const price of [0,6000]){const r=at([3,5,9,11],[3,5,9],{price});assert.deepEqual([r.taxi.eligible,r.taxi.reason,r.cut.cost],[null,'counts_differ',null]);
  assert.match(r.taxi.detail,/count his 2026 call-ups differently\. The league has Weeks 3, 5 and 9; MFL’s weekly pages show Weeks 3, 5, 9 and 11\./);assert.match(r.cut.why,/count his call-ups differently/);
  assert.equal(r.said('totaxi').say,'Can’t be confirmed');assert.match(r.said('totaxi').detail,/differently/);assert.match(r.said('cut').detail,/^Cost not available\. .*differently/);assert.doesNotMatch(JSON.stringify([r.said('cut'),r.cut]),/No penalty|6,?000/);}
 assert.match(at([],[4]).taxi.detail,/The league has Week 4; MFL’s weekly pages show none\./);assert.match(at(null,[4]).taxi.reason,/earlier_unreadable|eligible/);
 // the review is told the same
 assert.deepEqual(at([3],[3,5]).apart.map(x=>[x.id,x.priced]),[['71',false]]);assert.deepEqual(at([3],[3]).apart,[]);assert.equal(at(null,[3]).apart,undefined);
 assert.equal(countsApart({season:2026,callupHistory:{2026:{}}}),null,'nothing to compare until a counted season is over');
 // they agree: one count, and the league's price as before
 const same=at([3,5],[3,5]);assert.deepEqual([same.taxi.eligible,same.taxi.earlier,same.cut.cost],[true,2,0]);
 // a contract the count has nothing to do with keeps its price
 const vet=at([3,5,9,11],[3,5,9],{type:'Vet-WW',price:6000});assert.equal(vet.taxi.eligible,false);assert.equal(vet.cut.cost,6000);
});

// §B2: a call-up week is one he was active "or on IR"; "Putting a called-up player on IR does NOT avoid burning the week". The lineups never list injured reserve.
test('injured reserve: a week there counts, so a count that can’t see it is never a yes and never a free cut',()=>{
 const of=(o,st)=>{const t=team([rookie('71',st?{st}:{})],o);return t.rows.find(r=>r.id==='71');};
 // on injured reserve now, with no move on record this season: he was there before it began
 const still=of({weeks:{71:[]},taxiMoves:[]},'INJURED_RESERVE');assert.equal(still.taxi.eligible,null);assert.match(still.taxi.detail,/injured reserve this season. Those weeks count as call-ups too/);assert.equal(still.cut.cost,null,'never $0');
 // four active weeks settle it whatever else is missing
 assert.equal(of({weeks:{71:[1,2,3,4]},taxiMoves:[]},'INJURED_RESERVE').taxi.eligible,false);
});
// The league's ruling of October 16, 2026, in its own counter: a week his NFL team is off is not an active week.
test('a bye week uses no call-up, and a bye that isn’t known is never guessed',()=>{
 const said=answers=>(week,points)=>points?true:answers[week]??null,of=(active,answers={})=>countedWeeks(active,said(answers));
 assert.deepEqual(of([[9,4],[10,null],[11,0]],{10:false,11:true}),{weeks:[9,11],unsure:[]});assert.deepEqual(of([[10,0]],{10:false}).weeks,[]);
 assert.deepEqual(of([[9,4],[10,0]]),{weeks:null,unsure:[10]},'one week not known, so the count isn’t');assert.deepEqual(of([]).weeks,[]);assert.equal(of(null).weeks,null);
 assert.deepEqual(of([[5,1],[6,1],[7,0],[8,1],[9,1]]),{weeks:[5,6,8,9],unsure:[7]},'four that are certain settle it');
 assert.match(ask({weeks:[5,6,8,9],unsure:[7]}).detail,/^Active in at least 4 scoring weeks/,'and it says the count may be more');
 assert.match(ask({weeks:null,unsure:[7]}).detail,/Week 7 with no points/);
 // his weekly statistics read, through the page. The made-up league: DEN is off in Week 10
 const page=(weeks,box,o={})=>{setLeagueAnswers((name,args)=>name==='playerBox'&&args.playerId==='71'?box:null);try{return team([rookie('71')],{weeks:{71:weeks},points:w=>w===10?null:1,...o}).rows.find(x=>x.id==='71');}finally{setLeagueAnswers(null);}};
 const played=(...weeks)=>({weeks:weeks.map(([week,team])=>({week,box:{team}}))}),den=played([9,'DEN'],[11,'DEN']);
 const two=page([9,10,11],den);assert.match(two.taxi.text,/1 of 3 call-ups left/);assert.deepEqual(two.taxi.weeks,[9,11],'a real bye');assert.equal(two.cut.cost,0);
 assert.equal(page([8,9,10,11],den).taxi.eligible,true,'three call-ups and a bye, not four');assert.equal(page([7,8,9,10,11],null).taxi.eligible,false);
 for(const points of [()=>null,()=>0,w=>w===10?0:1]){const r=page([9,10,11],null,{points});assert.equal(r.taxi.eligible,null);assert.equal(r.taxi.weeks,null);assert.equal(r.cut.cost,null,'never $0 on a short count');assert.match(r.taxi.detail,/^He was active in Weeks? .*10.* with no points/);}
 const none=page([10],null,{nfl:null});assert.equal(none.taxi.eligible,null);assert.equal(none.cut.cost,null);
});
// The week is judged by the team he was on then, never the one he is on today.
test('a player traded in midseason: his old team’s bye and his new team’s, in both directions',()=>{
 const byes=Object.fromEntries(Array.from({length:32},(_,i)=>['T'+i,5+i%8])),on=(...weeks)=>({weeks:weeks.map(([week,team])=>({week,box:team?{team}:null}))}),uses=(week,points,box,now='T1')=>usesWeek({week,points,box,now,byes});
 // T0 is off in Week 5, T1 in Week 6, T4 in Week 9. He went from T4 to T1 after Week 7: Week 6 was T1's week off, but T4 played
 const later=on([4,'T4'],[5,'T4'],[7,'T4'],[8,'T1'],[10,'T1']);assert.equal(uses(6,0,later),true,'his new team’s bye, while he was on the old one');assert.equal(uses(6,null,later),true);
 assert.equal(uses(9,null,later),true,'his old team’s bye, after he left it');
 // and from T1 to T4 after Week 7: he had T1's week off, and T4's as well
 const early=on([4,'T1'],[5,'T1'],[7,'T1'],[8,'T4'],[10,'T4']);assert.equal(uses(6,null,early,'T4'),false,'his old team’s bye, while he was on it');assert.equal(uses(9,0,early,'T4'),false);
 // traded around the week itself: either could be right, so neither is said
 assert.equal(uses(6,null,on([5,'T4'],[7,'T1'])),null);assert.equal(uses(6,0,on([5,'T4'])),null);
 // no record of his teams: today's team alone never settles a week some team was off, whether or not it was his
 for(const box of [null,on(),on([6,null])])for(const week of [6,9])for(const points of [0,null])assert.equal(uses(week,points,box),null);
 // he scored, or has statistics that week, so he played
 assert.equal(uses(6,3.5,null),true);assert.equal(uses(6,-1,null),true);assert.equal(uses(6,0,on([6,'T4'])),true);
 // every team played: his had a game, whichever it was. With no team, or no list of byes, it isn't known
 assert.equal(uses(4,null,null),true);assert.equal(uses(4,null,null,null),null);assert.equal(uses(4,null,null,'FA'),null);assert.equal(usesWeek({week:4,now:'T1'}),null);assert.equal(usesWeek({week:4,now:'T1',byes:{T1:6}}),null,'a list with teams missing');
});
test('through the page: the traded player is never free to cut on a short count, and an open page draws again once his weeks are read',()=>{
 const s=world([rookie('71')],{weeks:{71:[7,8,9,10]},points:w=>w===10?0:1});let box=null;const now=()=>officeTeam(s,MINE).rows.find(r=>r.id==='71');
 setLeagueAnswers((name,args)=>name==='playerBox'&&args.playerId==='71'?box:null);
 try{const a=now();assert.deepEqual([a.taxi.eligible,a.taxi.reason,a.cut.cost,a.taxi.unsure],[null,'team_that_week',null,[10]]);assert.match(a.actions.find(x=>x.key==='totaxi').detail,/which NFL team he was on then isn’t on record/);
  box={weeks:[9,11].map(week=>({week,box:{team:'KC'}}))};const b=now();assert.equal(b.taxi.eligible,false,'he was on another team, which played: his fourth');assert.ok(b.cut.cost>0);
  assert.equal(now(),now(),'and it is worked out once');
 }finally{setLeagueAnswers(null);}
});
test('last season’s record: a player it doesn’t list, or holds for review, isn’t a player who used none',()=>{
 const at=(history,id='71')=>earlierCallups(history,id,{season:2027,year:2026});
 assert.equal(at({2026:{71:[3,4]}}),2);assert.equal(at({2026:{71:[]}}),0);for(const h of [null,{},{2026:{}},{2026:{71:null}},{2026:{71:'3,4'}}])assert.equal(at(h),null);
 assert.equal(earlierCallups({2026:{71:[1]},2027:{71:[2,3]}},'71',{season:2028,year:2026}),3);assert.equal(earlierCallups({2026:{71:[1]}},'71',{season:2028,year:2026}),null);
});
