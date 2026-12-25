// Saving a finished season's call-ups. Expected answers come from docs/league_context_v1.md §B2 (active "or on IR" at the lock, one a scoring week, cumulative,
// an unresolved history never $0), §G6 (final the Thursday morning after) and the league's ruling of October 16, 2026 (a bye week uses none).
// Every answer here is made up; nothing is asked of MFL.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {finalFrom,historyFrom,checkHistory,readCallups,callupModule,wanted,weeklyTeams,WEEKS} from '../scripts/lib/taxi_callups.mjs';
import {collect,capture,address,privateFolder} from '../scripts/capture_taxi_callups.mjs';
import {earlierCallups,taxiVerdict} from '../src/data/taxi_rule.js';
import {APP} from './lib/files.mjs';

const TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),NFL=Array.from({length:32},(_,i)=>'T'+String.fromCharCode(65+Math.floor(i/26),65+i%26));
const MONDAY=Date.UTC(2027,0,5,1,15)/1000,THURSDAY=Date.UTC(2027,0,7,17),AFTER=THURSDAY+3600e3;   // the last game kicks off Monday, January 4, 8:15 PM ET
/** Which NFL teams are off: two pairs a week from Week 5, so every team misses exactly one of the seventeen. */
const offIn=week=>week<5||week>12?[]:NFL.slice((week-5)*4,(week-5)*4+4),byeOf=team=>5+Math.floor(NFL.indexOf(team)/4);
const PICKS=[2025,2026].flatMap(year=>Array.from({length:72},(_,i)=>({year,round:Math.floor(i/12)+1,id:String(year*10+(year-2025)*100+i)})));
const later=year=>PICKS.filter(p=>p.year===year&&p.round>1).map(p=>p.id);
/** A made-up season. on: {id: {week: [franchise, status, score, {results: false to leave him out of the results}]}}. nfl: {id: his NFL team}. */
function season({on={},nfl={},short={},change}={}){
 const answers=new Map(),put=(file,body,readAt=new Date(AFTER).toISOString())=>answers.set(file,{body,readAt});
 for(let w=1;w<=WEEKS;w++){
  const n=String(w).padStart(2,'0'),off=offIn(w),playing=NFL.filter(t=>!off.includes(t));
  put('schedule_w'+n+'.json',{nflSchedule:{week:String(w),matchup:Array.from({length:playing.length/2},(_,i)=>({kickoff:String(MONDAY-(WEEKS-w)*7*86400-i*3600),gameSecondsRemaining:'0',team:[{id:playing[i*2]},{id:playing[i*2+1]}]}))}});
  const rosters=TEAMS.map((id,t)=>({id,player:Array.from({length:30},(_,i)=>({id:String(100+t*40+i),status:'ROSTER'}))})),results=TEAMS.map((id,t)=>({id,player:rosters[t].player.map(p=>({id:p.id,score:'5.0',status:'starter'}))}));
  for(const [id,weeks] of Object.entries(on)){const x=weeks[w];if(!x)continue;const [fid,status,score='1.0',o={}]=x,t=TEAMS.indexOf(fid);if(status)rosters[t].player.push({id,status});if(o.results??status==='ROSTER')results[t].player.push({id,score,status:'nonstarter'});}
  put('rosters_w'+n+'.json',{rosters:{franchise:rosters}});
  // in a playoff week MFL may list only the teams that play
  const listed=results.filter(f=>!(short[w]??[]).includes(f.id));put('results_w'+n+'.json',{weeklyResults:{week:String(w),matchup:[{franchise:listed.slice(0,2)}],franchise:listed.slice(2)}});
 }
 put('players.json',{players:{player:PICKS.map(p=>({id:p.id,team:nfl[p.id]??'TAA'}))}});
 for(const year of [2025,2026])put('draft_'+year+'.json',{draftResults:{draftUnit:{draftPick:PICKS.filter(p=>p.year===year).map((p,i)=>({round:String(p.round),pick:String(i%12+1),player:p.id}))}}});
 change?.(answers);return answers;
}
const [A,B,C,D]=later(2026),of=(o,at=AFTER)=>historyFrom(season(o),{season:2026,now:at,weekly:new Map(Object.entries(o.weekly??{}).map(([id,weeks])=>[id,Object.entries(weeks).map(([w,team])=>[Number(w),team])]))}),weeksOf=(o,id=A)=>of(o).players[id],R=(f='0001',s)=>[f,'ROSTER',s],IR=(f='0001')=>[f,'INJURED_RESERVE'],TAXI=(f='0001')=>[f,'TAXI_SQUAD'];

test('a call-up is a scoring week active or on injured reserve, one a week, whoever had him; every pick is listed',()=>{
 // TAA is off in Week 5
 assert.deepEqual(weeksOf({on:{[A]:{1:TAXI(),2:R(),3:IR(),4:TAXI()}}}),[2,3],'injured reserve burns the week too');
 assert.deepEqual(weeksOf({on:{[A]:{6:IR(),7:IR(),8:IR()}},weekly:{[A]:{4:'TAA',9:'TAA'}}}),[6,7,8],'injured reserve alone, never in a lineup');
 assert.deepEqual(weeksOf({on:{[A]:{2:R('0001'),9:R('0004'),17:R('0009')}}}),[2,9,17],'the count follows him through a trade');
 const all=of({}).players;assert.deepEqual(Object.keys(all).sort(),[...later(2025),...later(2026)].sort());assert.ok(Object.values(all).every(w=>Array.isArray(w)&&!w.length));assert.ok(!PICKS.some(p=>p.round===1&&p.id in all));
});
test('a bye week uses none, active or on injured reserve, unless he scored: then he was on another team',()=>{
 const weekly={[A]:{4:'TAA',6:'TAA'}};
 for(const score of ['0.0','',undefined])assert.deepEqual(weeksOf({on:{[A]:{4:R(),5:R('0001',score??''),6:R()}},weekly}),[4,6]);assert.deepEqual(weeksOf({on:{[A]:{5:IR(),6:IR()}},weekly}),[6]);
 assert.deepEqual(weeksOf({on:{[A]:{5:R('0001','7.5')}}}),[5]);assert.equal(byeOf(NFL[31]),12);
 assert.deepEqual(of({on:{[A]:{4:R(),5:R('0001','')}},weekly}).byes,{[A]:[5]},'and they are listed');
});
test('the bye is his team’s that week, not today’s: a player traded in midseason, in both directions, and one nobody can place',()=>{
 const [OLD,NEW]=[NFL[16],NFL[4]];assert.deepEqual([byeOf(OLD),byeOf(NEW)],[9,6]);   // off in Week 9, off in Week 6
 const moved=(from,to)=>({nfl:{[A]:to},weekly:{[A]:{5:from,7:from,8:to,10:to}}}),on={[A]:{5:R(),6:R('0001','0.0'),7:R(),9:R('0001','')}};
 // from OLD to NEW after Week 7: his new team's week off is a week OLD played, and he had left OLD before its own
 assert.deepEqual(weeksOf({on,...moved(OLD,NEW)}),[5,6,7,9]);assert.deepEqual(of({on,...moved(OLD,NEW)}).byes,{});
 // from NEW to OLD: both weeks off were his
 assert.deepEqual(weeksOf({on,...moved(NEW,OLD)}),[5,7]);assert.deepEqual(of({on,...moved(NEW,OLD)}).byes,{[A]:[6,9]});
 // a 0, or no score, with nothing that says his team that week: held, never a short count
 for(const score of ['0.0',''])for(const [why,o] of Object.entries({'no weekly record':{},'traded around that week':{weekly:{[A]:{5:OLD,7:NEW}}},'nothing before it':{weekly:{[A]:{7:NEW}}}})){
  const h=of({on:{[A]:{5:R(),6:R('0001',score)}},nfl:{[A]:NEW},...o});assert.equal(h.players[A],null,why);assert.match(h.held[A][0],/Week 6: .*which NFL team he was on then/);assert.deepEqual(h.byes,{});}
 // the same week for a team that isn't his today is no more certain, and four certain weeks still settle it
 assert.equal(weeksOf({on:{[A]:{9:R('0001','')}},nfl:{[A]:NEW}}),null);assert.deepEqual(weeksOf({on:{[A]:{1:R(),2:R(),3:R(),4:R(),6:R('0001','')}},nfl:{[A]:NEW}}),[1,2,3,4]);
 // a week every team played needs no team
 assert.deepEqual(weeksOf({on:{[A]:{3:R('0001',''),14:IR()}}}),[3,14]);
});
test('his teams come from the saved weekly statistics of that season, and no other',()=>{
 const book={schema:1,season:2026,seasons:{2026:{players:[[Number(A),[[1,'TAA',1],[2,'TAB']]]]}}};assert.deepEqual([...weeklyTeams(book,2026)],[[A,[[1,'TAA'],[2,'TAB']]]]);
 for(const bad of [null,{},{...book,season:2025},{...book,seasons:{}},{...book,seasons:{2026:{players:[]}}},{...book,seasons:{2026:{players:[[1,[['1','TAA']]]]}}}])assert.throws(()=>weeklyTeams(bad,2026),/weekly statistics/);
 const real=weeklyTeams(JSON.parse(fs.readFileSync(path.join(APP,'captures/statistics.json'),'utf8')),2026);assert.ok(real.size>1000);assert.ok([...real.values()].some(w=>new Set(w.map(x=>x[1])).size>1),'players who changed teams are in it');
});
test('a playoff week that lists only some teams still counts everyone from that week’s rosters',()=>{
 for(const week of [15,17])assert.deepEqual(weeksOf({on:{[A]:{[week]:R('0012')},[B]:{[week]:IR('0011')}},short:{[week]:['0009','0010','0011','0012']}}),[week]);
});
test('what the records disagree on, or can’t say, is held for review: null, never a short count',()=>{
 for(const [why,o] of Object.entries({
  'active that week, but missing from his team’s lineup':{on:{[A]:{3:['0001','ROSTER','',{results:false}]}}},'in a lineup while on the taxi squad':{on:{[A]:{3:['0001','TAXI_SQUAD','2.0',{results:true}]}}},
  'in a lineup, on no roster':{on:{[A]:{3:['0001','','2.0',{results:true}]}}},'a status nobody has seen':{on:{[A]:{3:['0001','SUSPENDED']}}},'no NFL team now':{on:{[A]:{3:R('0001','')}},nfl:{[A]:'FA'}}}))
  {const h=of(o);assert.equal(h.players[A],null,why);assert.ok(h.held[A].length);assert.deepEqual(h.players[B],[]);}
 // four that are certain settle it, whatever else is unclear
 assert.deepEqual(weeksOf({on:{[A]:{1:R(),2:R(),3:IR(),4:R(),8:['0001','SUSPENDED']}}}),[1,2,3,4]);
 // he scored, so he played, team or not
 assert.deepEqual(weeksOf({on:{[A]:{3:R('0001','4.0')}},nfl:{[A]:'FA'}}),[3]);
});
test('nothing is made before Week 17 is final',()=>{
 const w17=season().get('schedule_w17.json').body;assert.equal(finalFrom(w17,2026),THURSDAY);
 for(const at of [Date.UTC(2026,11,24),MONDAY*1000,MONDAY*1000+4*3600e3,THURSDAY-1])assert.throws(()=>of({},at),/isn’t final/);
 assert.throws(()=>of({change:a=>{a.get('schedule_w17.json').body.nflSchedule.matchup[3].gameSecondsRemaining='900';}}),/isn’t final/);
 for(const odd of [undefined,''])assert.throws(()=>of({change:a=>{a.get('schedule_w17.json').body.nflSchedule.matchup[3].gameSecondsRemaining=odd;}}),/isn’t final/);
 assert.throws(()=>of({change:a=>{a.get('schedule_w17.json').body.nflSchedule.matchup.pop();}}),/isn’t final/);
 // an answer read earlier is not used later
 for(const file of ['rosters_w17.json','players.json','results_w03.json'])assert.throws(()=>of({change:a=>{a.get(file).readAt='2027-01-04T12:00:00Z';}}),/read before/,file);
 assert.throws(()=>of({change:a=>{a.get('rosters_w17.json').readAt='2027-03-01T12:00:00Z';}}),/read time/,'or claims to be from later');
});
test('a missing or odd answer refuses the whole thing',()=>{
 const no=(change,why)=>assert.throws(()=>of({change}),why);
 no(a=>a.delete('rosters_w09.json'),/rosters_w09/);no(a=>{a.get('rosters_w09.json').body={error:'x'};},/Week 9/);no(a=>{a.get('rosters_w09.json').body.rosters.franchise.pop();},/Week 9/);
 no(a=>{a.get('rosters_w09.json').body.rosters.franchise[0].player=[];},/Week 9/);no(a=>{a.get('results_w09.json').body.weeklyResults.week='8';},/Week 9/);no(a=>{a.get('schedule_w09.json').body.nflSchedule.week='8';},/Week 9/);
 no(a=>{const p=a.get('rosters_w09.json').body.rosters.franchise;p[1].player.push({...p[0].player[0]});},/two rosters/);
 no(a=>{a.get('rosters_w09.json').body=structuredClone(a.get('rosters_w02.json').body);for(const f of a.get('rosters_w09.json').body.rosters.franchise)f.player=f.player.map(p=>({...p,id:String(Number(p.id)+2000)}));},/aren’t that week’s/);
 no(a=>{a.get('players.json').body.players.player.pop();},/player/);no(a=>{a.get('draft_2026.json').body.draftResults.draftUnit.draftPick.pop();},/2026 draft/);
 no(a=>{a.get('schedule_w03.json').body.nflSchedule.matchup.pop();},/one week off/);
});
test('the saved record is checked again before a page may use it',()=>{
 const good=of({on:{[A]:{2:R(),3:IR()},[B]:{3:['0001','SUSPENDED']}}}),history=checkHistory(good,{now:AFTER});
 assert.deepEqual([earlierCallups(history,A,{season:2027,year:2026}),earlierCallups(history,C,{season:2027,year:2026}),earlierCallups(history,B,{season:2027,year:2026}),earlierCallups(history,'1',{season:2027,year:2026})],[2,0,null,null]);
 const ask=(id,weeks=[])=>taxiVerdict({season:2027,round:2,year:2026,contractStatus:'Rookie-Draft',weeks,unscored:0,sawInjuredReserve:false,draftKnown:true,earlier:earlierCallups(history,id,{season:2027,year:2026})});
 assert.equal(ask(A).text,'Eligible · 1 of 3 call-ups left');assert.equal(ask(A,[1,2]).eligible,false);assert.equal(ask(B).eligible,null);assert.equal(ask(D).eligible,true);
 const bad=(change,why)=>{const r=structuredClone(good);change(r);assert.throws(()=>checkHistory(r,{now:AFTER}),why);};
 bad(r=>{r.weeks=16;},/Week 17/);bad(r=>{r.finalFrom='2027-01-04T17:00:00.000Z';},/Week 17/);bad(r=>{r.readAt='2027-01-05T17:00:00.000Z';},/Week 17/);assert.throws(()=>checkHistory(good,{now:THURSDAY-1}),/Week 17/);
 bad(r=>{r.kind='x';},/record/);bad(r=>{r.season=2025;},/record/);bad(r=>{delete r.players[A];},/players/);bad(r=>{r.players[A]=[3,2];},/weeks/);bad(r=>{r.players[A]=[18];},/weeks/);bad(r=>{r.players[A]=[2,2];},/weeks/);bad(r=>{r.players.x=[];},/players/);
});
test('asking: Week 17’s schedule first, nothing more while it isn’t final, public addresses only, one at a time',async()=>{
 const dir=fs.mkdtempSync(path.join(tmpdir(),'ups-callups-')),made=season({on:{[A]:{2:R()}}});
 try{
  const files=wanted(2026),asked=[],waits=[],answer=(late)=>async(url,init)=>{asked.push([url,init]);const w=files.find(f=>address(f)===url),body=structuredClone(made.get(w.file).body);if(late&&w.file==='schedule_w17.json')body.nflSchedule.matchup[0].gameSecondsRemaining='3600';return {ok:true,text:async()=>JSON.stringify(body)};};
  const wait=async ms=>{waits.push(ms);};
  await assert.rejects(collect(dir,2026,{ask:answer(),wait,now:()=>Date.UTC(2026,11,24)}),/isn’t final/);assert.equal(asked.length,0,'too early by the calendar: not even that is asked');
  await assert.rejects(collect(dir,2026,{ask:answer(true),wait,now:()=>AFTER}),/isn’t final/);assert.equal(asked.length,1);assert.match(asked[0][0],/TYPE=nflSchedule&W=17/);assert.deepEqual(fs.readdirSync(dir),[],'and nothing is kept');
  asked.length=0;assert.equal(await collect(dir,2026,{ask:answer(),wait,now:()=>AFTER}),files.length);assert.equal(files.length,54);assert.ok(waits.length>=files.length-1&&waits.every(ms=>ms>=1500));
  for(const [url,init] of asked){assert.match(url,/^https:\/\/www48\.myfantasyleague\.com\/202[56]\/export\?TYPE=(nflSchedule|rosters|weeklyResults|players|draftResults)&/);assert.doesNotMatch(url,/key|user|cookie|import/i);assert.equal(init.method,'GET');assert.deepEqual(Object.keys(init.headers),['Accept']);}
  const out=capture(dir,2026,{now:AFTER});assert.equal(out,path.join(dir,'callups_2026.json'));assert.equal(fs.statSync(out).mode&0o777,0o600);
  assert.deepEqual(readCallups(out,{now:AFTER})[2026][A],[2]);assert.throws(()=>readCallups(out,{now:THURSDAY-1}),/Week 17/);assert.equal(readCallups(undefined),null);assert.throws(()=>readCallups([out,out].join(path.delimiter),{now:AFTER}),/two records/);
  assert.match(callupModule(readCallups(out,{now:AFTER})),/^export const CALLUP_HISTORY = \{"2026":\{/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('the record stays out of the repository, and a normal build has none',()=>{
 assert.throws(()=>privateFolder(path.join(APP,'captures')),/outside/);assert.throws(()=>privateFolder(APP),/outside/);assert.throws(()=>privateFolder(undefined),/folder/);
 assert.match(fs.readFileSync(path.join(APP,'src/data/callup_history.js'),'utf8'),/export const CALLUP_HISTORY = null;\s*$/);
});
