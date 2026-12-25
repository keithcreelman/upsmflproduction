import test from 'node:test';
import assert from 'node:assert/strict';
import {samplePlayers,rankSamplePlayers} from '../src/data/sim_players.js';
import {statisticsPopulation,weeklyFinish,scoreWindow,researchRow,displayStatistics} from '../src/data/sim_statistics.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
test('Statistics and Players share exact scores, ranks and denominators for every sample franchise',()=>{
  for(const f of SIM_FRANCHISES){
    const source=statisticsPopulation(f.id);
    assert.deepEqual(source,rankSamplePlayers(samplePlayers(f.id)));
    const filtered=displayStatistics(source,{position:'QB',minimum:true});
    assert.ok(filtered.every(p=>p.pos==='QB'&&p.games>=7));
    assert.deepEqual(filtered,source.filter(p=>p.pos==='QB'&&p.games>=7));
  }
});
test('weekly finishes use competition rank and preserve true zero and missing scores',()=>{
  const pop=[{pos:'QB',weeks:[10]},{pos:'QB',weeks:[10]},{pos:'QB',weeks:[0]},{pos:'QB',weeks:[null]},{pos:'RB',weeks:[20]}];
  assert.deepEqual(pop.map(p=>weeklyFinish(pop,p,0)),[{rank:1,denom:3},{rank:1,denom:3},{rank:3,denom:3},{rank:null,denom:3},{rank:1,denom:1}]);
});
test('research windows and value never fabricate missing scores or salaries',()=>{
  assert.deepEqual(scoreWindow({weeks:[0,null,10]},0,3),{games:2,total:10,ppg:5});
  assert.deepEqual(scoreWindow({weeks:[null]},0,1),{games:0,total:null,ppg:null});
  const row=researchRow({weeks:Array(14).fill(null),points:null,salaries:[null,null],end:null});
  for(const k of ['prior','recent','move','low','high','value','escalation'])assert.equal(row[k],null);
  for(const p of statisticsPopulation('0008').map(researchRow)){
    if(p.ownership==='Free agent'){assert.equal(p.value,null);assert.equal(p.escalation,null);}
  }
});
// ---------- with league data ----------
import {statLine,bestWeeks,teamBests,sortLines,STATS_SECTIONS,MORE_SECTIONS} from '../src/screens/statistics.js';
const player=(id,weeks,over={})=>({id,name:'P'+id,pos:'RB',franchiseId:'0001',weeks,games:weeks.filter(v=>v!==null).length,points:weeks.reduce((a,v)=>v===null?a:a+v,0),ppg:null,pointsRank:null,ppgRank:null,
 lineups:weeks.map((v,i)=>v===null?null:{franchiseId:'0001',started:i%2===0}),finishes:weeks.map((points,i)=>({week:i+1,points,place:points===null?null:points>10?1:30,of:30,bye:false})),...over});
test('league statistics: a missing week is never a game, a real zero is, and a trend needs enough games both times',()=>{
 const zero=statLine(player('0',[0,20]));assert.deepEqual([zero.games,zero.low],[2,0]);
 const b=statLine(player('2',[5,5,null,null,null,null,9,9]));
 assert.equal(b.change,null);
 const none=statLine(player('3',[null,null]));
 assert.deepEqual([none.low,none.high,none.median,none.spread,none.top24],[null,null,null,null,0]);
});
test('league statistics: unknown values sort last both ways, and best weeks keep the team that had him',()=>{
 const lines=[statLine(player('1',[1,2])),statLine(player('2',[null,null],{points:null})),statLine(player('3',[9,30]))];
 assert.deepEqual(sortLines(lines,{key:'high',dir:'desc'}).map(r=>r.p.id),['3','1','2']);
 assert.deepEqual(sortLines(lines,{key:'high',dir:'asc'}).map(r=>r.p.id),['1','3','2']);
 const top=bestWeeks(lines.map(l=>l.p),2);assert.deepEqual(top.map(r=>[r.p.id,r.week,r.points]),[['3',2,30],['3',1,9]]);
 const [mine,other]=teamBests(lines.map(l=>l.p),['0001','0002']);
 assert.equal(mine.started.points,9);assert.equal(mine.benched.points,30);assert.equal(other.started,null);
 // The approved five (SV1). Week by week and Consistency now open inside Player stats, and How it works is Methods; the old addresses still open them (browser check).
 assert.deepEqual([...STATS_SECTIONS],['Player stats','Trends','Value','Records','Methods']);
 assert.deepEqual([...MORE_SECTIONS],['Points against','Schedule','Pace','Draft prices','Betting lines']);
});
// ---------- trends, salaries, changed scores and columns ----------
import {windows,least,changeLines,rising,nextSalary,FLOORS} from '../src/data/stat_trends.js';
import {CHANGES,CHANGE_TYPES,changeEffects,changesFor} from '../src/data/stat_corrections.js';
import {USE,WAITING,filterChoices,withheldFilters} from '../src/data/statistics_columns.js';
import {sameRules} from '../src/data/statistics_model.js';
import {playerIndex} from '../src/data/player_index.js';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {readStatistics} from '../scripts/lib/statistics_snapshot.mjs';
import {APP} from './lib/files.mjs';
const snapshot=readPinnedProjection(APP),index=playerIndex(snapshot),book=JSON.parse(JSON.stringify(readStatistics(APP))),by=name=>index.players.find(p=>p.name===name);
test('Trends: two stretches of weeks, with enough scored weeks in both or no figure',()=>{
 assert.deepEqual(windows(14),{recent:[11,14],before:[1,10]});assert.deepEqual(windows(14,4,'same'),{recent:[11,14],before:[7,10]});assert.equal(windows(5),null);
 assert.deepEqual(least(4,10),[3,4]);assert.deepEqual(least(4,4),[3,3]);
 const lines=changeLines({index,book,players:index.players.filter(p=>p.pos==='RB'),windows:windows(14)}),corum=lines.find(r=>r.p.name==='Blake Corum'),short=lines.find(r=>r.recent.weeks<3);
 // the approved picture's own first row
 assert.deepEqual([corum.before.use.toFixed(1),corum.recent.use.toFixed(1),corum.use.toFixed(1),corum.before.weeks,corum.recent.weeks,corum.before.ppg.toFixed(1),corum.recent.ppg.toFixed(1),corum.driver],['12.4','22.7','10.3',10,3,'12.2','19.6','usage']);
 assert.equal(short.enough,false);assert.equal(changeLines({index,book:null,players:[by('Blake Corum')],windows:windows(14)})[0].use,null,'no box scores, no figure');
 assert.ok(changeLines({index,book,players:index.players.filter(p=>p.pos==='LB'),windows:windows(14)}).every(r=>r.use===null),'defenders would need snaps');
 for(const r of rising(lines))assert.ok(!r.p.franchiseId&&r.recent.use>=3&&(!r.before.use||r.recent.use>=r.before.use*1.25));assert.equal(FLOORS.RB,6);
});
test('Next season’s salary: up, down, flat, or the contract ends; an unread contract is none of them',()=>{
 const c=(currentSalary,next,remainingYears=2)=>({currentSalary,remainingYears,salarySchedule:[currentSalary,next]});
 assert.deepEqual([nextSalary(c(1000,3000)).kind,nextSalary(c(3000,1000)).change,nextSalary(c(5,5)).kind,nextSalary(c(5,null,1)).kind,nextSalary(c(5,null)),nextSalary(null)],['up',-2000,'flat','end',null,null]);
 const kinds={};for(const p of index.players.filter(p=>p.franchiseId)){const k=nextSalary(p.contract)?.kind??'unread';kinds[k]=(kinds[k]??0)+1;}
 assert.equal(Object.values(kinds).reduce((a,b)=>a+b,0),index.players.filter(p=>p.franchiseId).length,'every rostered player is counted once');
});
test('Stat corrections: every change is what MFL has now, and what it did is worked out both ways',()=>{
 assert.deepEqual(CHANGE_TYPES.map(t=>t[0]),['Official scoring correction','MFL score updated','MFL score added','UPS data correction']);
 const effects=changeEffects(index,snapshot),find=name=>effects.find(c=>c.p.name===name&&c.week===14);
 for(const c of effects){assert.equal(c.p.allWeeks[c.week-1],c.revised);assert.equal(c.type,c.original===null?'MFL score added':'MFL score updated','never called an official correction');}
 assert.equal(CHANGES.filter(c=>c.week===14).length,18);
 const t=find('Tuli Tuipulotu');assert.deepEqual([t.before.ppg.toFixed(2),t.after.ppg.toFixed(2),t.before.ppgRank,t.after.ppgRank,t.before.pointsRank,t.after.pointsRank],['6.54','6.65','32','T-29','30','T-27']);
 const b=find('Dane Belton');assert.equal(b.line.started,true);assert.deepEqual([b.games[0].before,b.games[0].after,b.games.map(g=>g.result+' '+g.against+' '+g.changed).sort()],[247.3,247,['W 193.9 false','W 211.4 false']]);
 const added=find('Shaun Wade');assert.deepEqual([added.original,added.before.games,added.before.ppg,added.after.games],[null,0,null,1],'no score is not a zero');
 assert.ok(effects.filter(c=>c.week>index.regularThrough).every(c=>c.before===null&&c.after===null),'a playoff week never moves a regular-season figure');
 assert.ok(changesFor(index).has(by('Jaylen Warren').id));
});
test('Columns: every position opens with football figures, and what isn’t cleared has a place, a reason and no value',()=>{
 for(const pos of ['QB','RB','WR','TE','PK','PN','DL','LB','DB'])assert.ok(USE[pos].length>=4,pos);
 for(const w of Object.values(WAITING)){assert.ok(w.why&&w.state);assert.equal(w.value,undefined);}
 assert.ok(withheldFilters('DL').includes('Snap % ≥'));assert.ok(!filterChoices('DL').some(([,n])=>/snap/i.test(n)));
 assert.equal(sameRules(2025,2026),sameRules(2026,2025));assert.ok(sameRules(2025,2026));assert.equal(sameRules(2012,2026),null,'a pair nobody compared isn’t called the same');
});
